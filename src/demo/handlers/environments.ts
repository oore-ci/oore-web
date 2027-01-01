import { vCreatePromotionRequest } from '@oore/client/valibot'
import { HttpResponse } from 'msw'
import * as z from 'zod'
import { approversSummary, playTrackStagesRollouts } from '../rules'
import { PIPELINE_IDS } from '../seed'
import { demoReadiness } from '../data/readiness'
import type { DemoEnvironment, DemoPromotion } from '../data/environments'
import type { DemoRelease } from '../data/releases'
import type { DemoPersona } from '../personas'
import { getDemoPersonaFromRequest, getDemoProjectRole } from '../personas'
import { demoState } from '../state'
import { demoApi } from './api'
import {
  nowEpoch,
  demoDelay,
  demoError,
  demoNotFound,
  json,
  parseBody,
  projectOnly,
  projectRead,
  uid,
} from './helpers'
import { withReleaseContext } from './releases'

const policySchema = z.object({
  steps: z.array(z.number()).optional(),
  interval_hours: z.number().optional(),
  crash_rate_threshold: z.number().nullish(),
  phased_release_policy: z
    .object({
      min_day: z.number().optional(),
      max_hang_rate: z.number(),
      max_launch_time_ms: z.number(),
    })
    .nullish(),
})
const approversSchema = z.object({
  role: z.enum(['developer', 'maintainer']).nullish(),
  user_ids: z.array(z.string()).optional(),
})
const environmentSchema = z.object({
  key: z.string(),
  name: z.string(),
  store: z.enum(['google_play', 'app_store']),
  track: z.string(),
  approval_required: z.boolean().optional(),
  approvers: approversSchema.nullish(),
  submit_for_review: z.boolean().optional(),
  notification_channel_id: z.string().nullish(),
  rollout_policy: policySchema.nullish(),
})
const environmentEditSchema = z.object({
  name: z.string().nullish(),
  track: z.string().nullish(),
  position: z.number().nullish(),
  approval_required: z.boolean().nullish(),
  approvers: approversSchema.nullish(),
  submit_for_review: z.boolean().nullish(),
  notification_channel_id: z.string().nullish(),
  rollout_policy: policySchema.nullish(),
})
const decisionSchema = z.object({ reason: z.string().nullish() })

export const findEnv = (id: string | null | undefined) =>
  demoState.environments.find((e) => e.id === id)
const channelOf = (id: string | null | undefined) => {
  const channel = demoState.notificationChannels.find((c) => c.id === id)
  return (
    channel && { id: channel.id, name: channel.name, enabled: channel.enabled }
  )
}
const seesChannels = (p: DemoPersona) =>
  p.role === 'owner' || p.role === 'admin'
const emailOf = (id: string | undefined) =>
  id ? demoState.users.find((u) => u.id === id)?.email : undefined

const approversFrom = (
  sent: z.infer<typeof approversSchema> | null | undefined,
): DemoEnvironment['approvers'] => ({
  role: sent?.role ?? undefined,
  users: (sent?.user_ids ?? []).map((user_id) => ({
    user_id,
    email: emailOf(user_id) ?? user_id,
  })),
})

/** Mirrors the daemon: named approvers and an approver role, else maintainers. */
export function canApprove(p: DemoPersona, env: DemoEnvironment | undefined) {
  if (p.role === 'owner' || p.role === 'admin') return true
  if (!env) return false
  const role = getDemoProjectRole(p, env.project_id)
  if (!role || role === 'viewer') return false
  const a = env.approvers
  const users = a?.users ?? []
  if (!a?.role && !users.length) return role === 'maintainer'
  if (a?.role === 'developer') return true
  if (a?.role === 'maintainer' && role === 'maintainer') return true
  return users.some((u) => u.user_id === p.userId)
}

function withPromotionContext(promo: DemoPromotion, persona: DemoPersona) {
  const env = findEnv(promo.environment_id)
  const src = demoState.releases.find((r) => r.id === promo.source_release_id)
  return {
    ...promo,
    environment_name: env?.name ?? 'Deleted',
    source_environment_name: findEnv(src?.environment_id)?.name,
    requested_by_email: emailOf(promo.requested_by),
    decided_by_email: emailOf(promo.decided_by),
    can_decide: promo.state === 'pending' && canApprove(persona, env),
  }
}

function promote(
  promo: DemoPromotion,
  env: DemoEnvironment,
  persona: DemoPersona,
) {
  const src = demoState.releases.find((r) => r.id === promo.source_release_id)
  if (!src) return
  const steps = env.rollout_policy.steps ?? [1]
  const appStore = env.store === 'app_store'
  // An App Store version waits for App Review; TestFlight testers have it at once.
  const inReview = appStore && env.track === 'app_store'
  const first =
    appStore || !playTrackStagesRollouts(env.track) ? 1 : (steps.at(0) ?? 1)
  const now = nowEpoch()
  const release: DemoRelease = {
    ...src,
    id: `rel-demo-promoted-${Date.now()}`,
    track: env.track,
    state: inReview ? 'in_review' : first >= 1 ? 'complete' : 'rolling',
    rollout_fraction: inReview ? 0 : first,
    next_fraction: first >= 1 ? null : (steps.find((s) => s > first) ?? null),
    next_step_at:
      first >= 1
        ? null
        : nowEpoch() + 3600 * (env.rollout_policy.interval_hours ?? 24),
    policy: env.rollout_policy,
    crash_rate_threshold: env.rollout_policy.crash_rate_threshold,
    environment_id: env.id,
    environment_name: env.name,
    promoted_from_release_id: src.id,
    awaiting_approval: false,
    created_at: now,
    updated_at: now,
  }
  demoState.releases.unshift(release)
  const suffix = inReview
    ? env.submit_for_review
      ? `. Submitted version ${src.version_name ?? ''} for App Store review`
      : `. Build attached to version ${src.version_name ?? ''}; submit it for review in App Store Connect`
    : appStore
      ? `. Available in TestFlight to ${env.track}`
      : ''
  demoState.releaseHistory[release.id] = [
    {
      id: `relh-demo-${Date.now()}`,
      at: now,
      actor_id: persona.userId,
      actor_email: persona.email,
      to_state: release.state,
      to_fraction: release.rollout_fraction,
      reason: `Promoted from ${src.environment_name ?? `the ${src.track} track`} without a new build${suffix}`,
    },
  ]
  promo.state = 'completed'
  promo.release_id = release.id
  promo.updated_at = now
}

export const environmentHandlers = [
  demoApi.listProjectEnvironments(
    projectRead(150, ({ params, request }) => {
      const persona = getDemoPersonaFromRequest(request)
      const pid = String(params.project_id)
      const environments = demoState.environments
        .filter((e) => e.project_id === pid)
        .sort((a, b) => a.position - b.position)
        .map((e) => {
          const latest = demoState.releases
            .filter((r) => r.environment_id === e.id)
            .sort((a, b) => b.created_at - a.created_at)[0]
          return {
            ...e,
            // Read again, as the channel may have changed or gone.
            notification_channel: seesChannels(persona)
              ? channelOf(e.notification_channel?.id)
              : undefined,
            latest_release: latest
              ? withReleaseContext(latest, persona)
              : undefined,
          }
        })
      const promotions = demoState.promotions
        .filter((p) => p.project_id === pid)
        .sort((a, b) => b.created_at - a.created_at)
        .slice(0, 25)
        .map((p) => withPromotionContext(p, persona))
      return json({ environments, promotions })
    }),
  ),

  demoApi.createProjectEnvironment(
    projectOnly('pipelines:write', 250, async ({ request }, pid) => {
      const body = await parseBody(request, environmentSchema)
      const now = nowEpoch()
      const made: DemoEnvironment = {
        id: uid('env-demo'),
        project_id: pid,
        key: body.key,
        name: body.name,
        store: body.store,
        track: body.track,
        position: demoState.environments.filter((e) => e.project_id === pid)
          .length,
        approval_required: body.approval_required ?? false,
        approvers: approversFrom(body.approvers),
        rollout_policy: body.rollout_policy ?? { steps: [1] },
        promotable: true,
        submit_for_review: body.submit_for_review ?? false,
        notification_channel: channelOf(body.notification_channel_id),
        created_at: now,
        updated_at: now,
      }
      demoState.environments.push(made)
      return json(made)
    }),
  ),

  demoApi.updateProjectEnvironment(
    projectOnly('pipelines:write', 250, async ({ params, request }, pid) => {
      const body = await parseBody(request, environmentEditSchema)
      const own = demoState.environments
        .filter((e) => e.project_id === pid)
        .toSorted((a, b) => a.position - b.position)
      const env = own.find((e) => e.id === String(params.environment_id))
      if (!env) return demoNotFound('Environment')
      if (body.position != null) {
        const rest = own.filter((e) => e.id !== env.id)
        rest.splice(body.position, 0, env)
        for (const [position, each] of rest.entries()) each.position = position
      }
      env.name = body.name ?? env.name
      env.track = body.track ?? env.track
      env.approval_required = body.approval_required ?? env.approval_required
      if (body.approvers) env.approvers = approversFrom(body.approvers)
      env.submit_for_review = body.submit_for_review ?? env.submit_for_review
      env.rollout_policy = body.rollout_policy ?? env.rollout_policy
      if (body.notification_channel_id != null) {
        env.notification_channel = channelOf(body.notification_channel_id)
      }
      env.updated_at = nowEpoch()
      return json(env)
    }),
  ),

  demoApi.deleteProjectEnvironment(
    projectOnly('pipelines:write', 250, ({ params }) => {
      const id = String(params.environment_id)
      demoState.environments = demoState.environments.filter((e) => e.id !== id)
      demoState.promotions = demoState.promotions.filter(
        (p) => p.environment_id !== id,
      )
      return new HttpResponse(null, { status: 204 })
    }),
  ),

  demoApi.getPromotionReadiness(
    projectRead(700, ({ params }) => {
      const env = demoState.environments.find(
        (e) => e.id === String(params.environment_id),
      )
      if (!env) return demoNotFound('Environment')
      return json({
        checked_at: nowEpoch(),
        pipeline_id: PIPELINE_IDS.shopAndroid,
        preflight: 'auto',
        items: demoReadiness(env.store),
      })
    }),
  ),

  demoApi.promoteBuild(async ({ params, request }) => {
    await demoDelay(400)
    const persona = getDemoPersonaFromRequest(request)
    const pid = String(params.project_id)
    const role = getDemoProjectRole(persona, pid)
    if (!role) return demoNotFound('Project')
    const body = await parseBody(request, vCreatePromotionRequest)
    const env = demoState.environments.find(
      (e) => e.id === body.environment_id && e.project_id === pid,
    )
    if (!env) return demoNotFound('Environment')
    if (!(env.approval_required ? role !== 'viewer' : role === 'maintainer')) {
      return demoError('Maintainer role required', 'permission_denied', 403)
    }
    if (
      demoState.releases.some(
        (r) =>
          r.build_id === body.build_id &&
          r.environment_id === env.id &&
          r.state !== 'failed',
      )
    ) {
      return demoError(
        `This build already has a release in ${env.name}`,
        'already_in_environment',
        409,
      )
    }
    if (
      demoState.promotions.some(
        (p) =>
          p.build_id === body.build_id &&
          p.environment_id === env.id &&
          p.state === 'pending',
      )
    ) {
      return demoError('Already waiting for approval', 'promotion_pending', 409)
    }
    const src = demoState.releases
      .filter(
        (r) =>
          r.build_id === body.build_id &&
          r.store === env.store &&
          !(r.store === 'app_store' && r.track === 'app_store') &&
          ['rolling', 'paused', 'complete'].includes(r.state) &&
          r.environment_id !== env.id,
      )
      .sort((a, b) => b.created_at - a.created_at)[0]
    if (!src) {
      return demoError(
        env.store === 'app_store'
          ? 'This build has no TestFlight release to promote.'
          : 'This build has no live Google Play release to promote.',
        'no_source_release',
        409,
      )
    }
    const now = nowEpoch()
    const promo: DemoPromotion = {
      id: `promo-demo-${Date.now()}`,
      project_id: pid,
      build_id: body.build_id,
      build_number: src.build_number,
      version_name: src.version_name,
      version_code: src.version_code,
      environment_id: env.id,
      source_release_id: src.id,
      source_track: src.track,
      state: env.approval_required ? 'pending' : 'promoting',
      reason: body.reason,
      requested_by: persona.userId,
      created_at: now,
      updated_at: now,
    }
    demoState.promotions.unshift(promo)
    if (!env.approval_required) promote(promo, env, persona)
    return HttpResponse.json(withPromotionContext(promo, persona))
  }),

  ...(['approvePromotion', 'rejectPromotion'] as const).map((op) =>
    demoApi[op](async ({ params, request }) => {
      await demoDelay(400)
      const persona = getDemoPersonaFromRequest(request)
      const promo = demoState.promotions.find(
        (p) =>
          p.id === params.promotion_id && p.project_id === params.project_id,
      )
      if (!promo || !getDemoProjectRole(persona, promo.project_id)) {
        return demoNotFound('Promotion')
      }
      const env = findEnv(promo.environment_id)
      if (!canApprove(persona, env)) {
        return demoError(
          `Only these people can approve or reject promotions into ${env?.name ?? 'this environment'}: ${approversSummary(env?.approvers)}`,
          'permission_denied',
          403,
        )
      }
      if (promo.state !== 'pending') {
        return demoError(
          'Not waiting for approval',
          'promotion_not_pending',
          409,
        )
      }
      const body = decisionSchema.parse(await request.json().catch(() => ({})))
      promo.decided_by = persona.userId
      promo.decided_at = nowEpoch()
      promo.decision_reason = body.reason
      if (op === 'rejectPromotion' || !env) {
        promo.state = 'rejected'
        promo.updated_at = nowEpoch()
      } else {
        promote(promo, env, persona)
      }
      return json(withPromotionContext(promo, persona))
    }),
  ),
]
