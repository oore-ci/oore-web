import { demoApi } from './api'
import * as z from 'zod'
import type {
  ProjectRole,
  ReleaseAction,
  ReleaseCalendarEntry,
} from '@oore/client/models'
import type { DemoRelease } from '../data/releases'
import { demoStoreVitals } from '../data/store-vitals'
import type { DemoPersona } from '../personas'
import { getDemoPersonaFromRequest, getDemoProjectRole } from '../personas'
import { demoState } from '../state'
import { startDemoRead } from '../store-reads'
import {
  nowEpoch,
  demoDelay,
  demoError,
  demoNotFound,
  json,
  paginate,
  type DemoCtx,
} from './helpers'
import { demoActiveFreeze, demoFrozenResponse } from './release-freezes'

const releaseActionBodySchema = z.looseObject({
  reason: z.string().nullish(),
  fraction: z.number().nullish(),
})

const refreshBodySchema = z.looseObject({ project_id: z.string().nullish() })

/** Store entries one press of Check now reads. */
const MOST_READ = 20

const ALL_RELEASE_ACTIONS: Array<ReleaseAction> = [
  'approve',
  'raise',
  'pause',
  'resume',
  'halt',
  'complete',
  'retry',
  'release_now',
  'resubmit',
  'pull_from_review',
  'mark_sent_for_review',
  'mark_rejected',
  'attach_schedule',
  'detach_schedule',
]
const ROLE_ACTIONS = {
  maintainer: new Set<ReleaseAction>(ALL_RELEASE_ACTIONS),
  developer: new Set<ReleaseAction>(['pause', 'halt', 'retry']),
  viewer: new Set<ReleaseAction>(),
} satisfies Record<ProjectRole, ReadonlySet<ReleaseAction>>

const FREEZE_BLOCKED = new Set<ReleaseAction>([
  'raise',
  'resume',
  'complete',
  'approve',
  'release_now',
  'resubmit',
])

function stateActions(r: DemoRelease): Array<ReleaseAction> {
  if (r.awaiting_approval) return ['approve']
  const apple = r.store === 'app_store'
  switch (r.state) {
    case 'rolling':
      return apple
        ? ['pause', 'complete']
        : [
            'raise',
            'pause',
            'halt',
            'complete',
            r.auto_rollout ? 'detach_schedule' : 'attach_schedule',
          ]
    case 'paused':
      // Google Play has no way to halt a draft.
      return apple || r.rollout_fraction === 0
        ? ['resume', 'complete']
        : ['resume', 'halt', 'complete']
    case 'halted':
      return ['resume']
    case 'blocked':
      return apple ? ['retry'] : ['mark_sent_for_review', 'mark_rejected']
    case 'in_review':
      return apple ? ['retry', 'pull_from_review'] : []
    case 'approved':
      return ['release_now', 'retry', 'pull_from_review']
    case 'rejected':
      return apple ? ['resubmit'] : []
    case 'uploading':
    case 'processing':
      return apple ? ['retry'] : []
    default:
      return []
  }
}

const submittable = (release: DemoRelease) =>
  release.store === 'app_store' &&
  release.track === 'app_store' &&
  (release.state === 'blocked' || release.state === 'rejected')

const scheduleBodySchema = z.looseObject({ submit_at: z.number() })

const scheduleHandler =
  (change: (release: DemoRelease, email: string, at: number) => void) =>
  async ({ params, request }: DemoCtx) => {
    await demoDelay(250)
    const persona = getDemoPersonaFromRequest(request)
    const release = demoState.releases.find((c) => c.id === params.release_id)
    if (!release || !getDemoProjectRole(persona, release.project_id))
      return demoNotFound('Release')
    if (!withReleaseContext(release, persona).can_schedule_submission)
      return demoError('This version cannot be scheduled', 'forbidden', 403)
    const body = scheduleBodySchema.safeParse(
      await request.json().catch(() => null),
    ).data
    change(release, persona.email, body?.submit_at ?? 0)
    return json(withReleaseContext(release, persona))
  }

/** What the daemon would have on its calendar for one release. */
function calendarOf(release: DemoRelease): Array<ReleaseCalendarEntry> {
  const entry = (
    kind: ReleaseCalendarEntry['kind'],
    at: number,
  ): ReleaseCalendarEntry => ({
    kind,
    at,
    project_id: release.project_id,
    project_name:
      demoState.projects.find((p) => p.id === release.project_id)?.name ??
      'Unknown app',
    release_id: release.id,
    store: release.store,
    track: release.track,
    version_name: release.version_name,
    release_state: release.state,
  })
  const schedule = release.submission_schedule
  const live = (demoState.releaseHistory[release.id] ?? [])
    .filter((h) => h.to_state === 'rolling' || h.to_state === 'complete')
    .map((h) => h.at)
  const reaches = ['app_store', 'production'].includes(release.track)
  return [
    ...(schedule
      ? [
          {
            ...entry('submission', schedule.submit_at),
            submission_status: schedule.status,
          },
        ]
      : []),
    ...(release.state === 'rolling' && release.next_step_at
      ? [entry('rollout_step', release.next_step_at)]
      : []),
    ...(reaches && live.length > 0 ? [entry('live', Math.min(...live))] : []),
  ]
}

export function withReleaseContext(release: DemoRelease, persona: DemoPersona) {
  const role = getDemoProjectRole(persona, release.project_id)
  const allowed = role ? ROLE_ACTIONS[role] : new Set<ReleaseAction>()
  return {
    ...release,
    project_name:
      demoState.projects.find((p) => p.id === release.project_id)?.name ??
      'Unknown app',
    allowed_actions: stateActions(release).filter((a) => allowed.has(a)),
    can_schedule_submission: allowed.has('resubmit') && submittable(release),
  }
}

const nextFraction = (r: DemoRelease): number | null =>
  (r.policy.steps ?? []).find((step) => step > r.rollout_fraction) ?? null

interface ActionOutcome {
  state: DemoRelease['state']
  fraction: number
}

function applyAction(
  r: DemoRelease,
  action: ReleaseAction,
  fraction: number | null | undefined,
): ActionOutcome {
  const f = r.rollout_fraction
  switch (action) {
    case 'raise': {
      const target = fraction ?? nextFraction(r) ?? 1
      return { state: target >= 1 ? 'complete' : 'rolling', fraction: target }
    }
    case 'pause':
      return { state: 'paused', fraction: f }
    case 'resume':
      // A draft starts with the first step.
      return {
        state: 'rolling',
        fraction: f === 0 ? (r.policy.steps?.[0] ?? 1) : f,
      }
    case 'halt':
      return { state: 'halted', fraction: f }
    case 'complete':
    case 'release_now':
      return { state: 'complete', fraction: 1 }
    case 'resubmit':
      return { state: 'in_review', fraction: 0 }
    // The daemon files what a person took back under rejected, as Apple does.
    case 'pull_from_review':
      return { state: 'rejected', fraction: 0 }
    case 'mark_sent_for_review':
      return f >= 1
        ? { state: 'complete', fraction: 1 }
        : { state: 'rolling', fraction: f }
    case 'mark_rejected':
      return { state: 'rejected', fraction: f }
    default:
      return { state: r.state, fraction: f }
  }
}

const releaseActionHandler =
  (action: ReleaseAction) =>
  async ({ params, request }: DemoCtx) => {
    await demoDelay(250)
    const persona = getDemoPersonaFromRequest(request)
    const release = demoState.releases.find((c) => c.id === params.release_id)
    if (!release || !getDemoProjectRole(persona, release.project_id))
      return demoNotFound('Release')
    if (
      !withReleaseContext(release, persona).allowed_actions.includes(action)
    ) {
      return demoError(`Cannot ${action} this release`, 'forbidden', 403)
    }
    const freeze = demoActiveFreeze(release.project_id)
    if (freeze && FREEZE_BLOCKED.has(action)) return demoFrozenResponse(freeze)
    const body = releaseActionBodySchema.parse(
      await request.json().catch(() => ({})),
    )
    const next = applyAction(release, action, body.fraction)
    const now = nowEpoch()
    ;(demoState.releaseHistory[release.id] ??= []).unshift({
      id: `relh-demo-${Date.now()}`,
      at: now,
      actor_id: persona.userId,
      actor_email: persona.email,
      from_state: release.state,
      to_state: next.state,
      from_fraction: release.rollout_fraction,
      to_fraction: next.fraction,
      reason: body.reason,
    })
    if (action === 'approve') {
      release.awaiting_approval = false
      release.approved_at = now
      release.approved_by_email = persona.email
    }
    if (action === 'attach_schedule') release.auto_rollout = true
    if (action === 'detach_schedule') release.auto_rollout = false
    release.state = next.state
    release.rollout_fraction = next.fraction
    if (action === 'resubmit') release.store_status = 'WAITING_FOR_REVIEW'
    else if (action === 'pull_from_review')
      release.store_status = 'DEVELOPER_REJECTED'
    if (next.state !== 'blocked' && next.state !== 'rejected')
      release.state_reason = null
    release.next_fraction =
      next.state === 'rolling' && release.auto_rollout
        ? nextFraction(release)
        : null
    release.next_step_at =
      release.next_fraction == null
        ? null
        : nowEpoch() + 3600 * (release.policy.interval_hours ?? 24)
    release.updated_at = now
    return json(withReleaseContext(release, persona))
  }

const ACTION_ROUTES = [
  ['approveRelease', 'approve'],
  ['raiseRelease', 'raise'],
  ['pauseRelease', 'pause'],
  ['resumeRelease', 'resume'],
  ['haltRelease', 'halt'],
  ['completeRelease', 'complete'],
  ['retryRelease', 'retry'],
  ['releaseNowRelease', 'release_now'],
  ['resubmitRelease', 'resubmit'],
  ['pullFromReviewRelease', 'pull_from_review'],
  ['markSentForReviewRelease', 'mark_sent_for_review'],
  ['markRejectedRelease', 'mark_rejected'],
  ['attachScheduleRelease', 'attach_schedule'],
  ['detachScheduleRelease', 'detach_schedule'],
] as const

export const releaseHandlers = [
  demoApi.getStoreVitals(async ({ request }) => {
    await demoDelay(150)
    if (demoState.scenario === 'degraded')
      return demoError('The store numbers are not there', 'store_error', 500)
    const persona = getDemoPersonaFromRequest(request)
    return json(
      demoStoreVitals(
        demoState.projects.filter((p) => getDemoProjectRole(persona, p.id)),
        demoState.storeVitals,
        demoState.firebase,
      ),
    )
  }),

  demoApi.refreshStoreVitals(async ({ request }) => {
    await demoDelay(150)
    const persona = getDemoPersonaFromRequest(request)
    const seen = demoState.projects.filter((p) =>
      getDemoProjectRole(persona, p.id),
    )
    const asked = refreshBodySchema.safeParse(
      await request.json().catch(() => null),
    ).data?.project_id
    if (asked && !seen.some((project) => project.id === asked))
      return demoNotFound('Project')
    // Like the daemon: the ones read longest ago, so many at a time. What a
    // store refuses keeps the time of its last numbers.
    const all = demoState.storeVitals.filter(
      (app) =>
        (!asked || app.project_id === asked) &&
        seen.some((project) => project.id === app.project_id),
    )
    const due = all
      .toSorted((a, b) => (a.refreshed_at ?? 0) - (b.refreshed_at ?? 0))
      .slice(0, MOST_READ)
    for (const { id } of seen) if (!asked || id === asked) startDemoRead(id)
    for (const app of due) {
      if (!app.error) app.refreshed_at = Math.floor(Date.now() / 1000)
    }
    return json({
      ...demoStoreVitals(seen, demoState.storeVitals, demoState.firebase),
      refresh: {
        total: all.length,
        read: due.length,
        failed: due.filter((app) => app.error).length,
        waiting: all.length - due.length,
      },
    })
  }),

  demoApi.syncStoreReleases(async ({ request }) => {
    await demoDelay(900)
    const persona = getDemoPersonaFromRequest(request)
    const manages = demoState.projects.some(
      ({ id }) => getDemoProjectRole(persona, id) === 'maintainer',
    )
    if (!manages) {
      return demoError(
        "You can't manage releases in that project",
        'forbidden',
        403,
      )
    }
    return json({ adopted: 0, apps: 3, errors: [] })
  }),

  demoApi.listReleases(async ({ request }) => {
    await demoDelay(150)
    const sp = new URL(request.url).searchParams
    const persona = getDemoPersonaFromRequest(request)
    const projectId = sp.get('project_id')
    const buildId = sp.get('build_id')
    const origin = sp.get('origin')
    const states = sp.get('state')?.split(',').filter(Boolean)
    const releases = demoState.releases
      .filter(
        (r) =>
          getDemoProjectRole(persona, r.project_id) &&
          (!projectId || r.project_id === projectId) &&
          (!buildId || r.build_id === buildId) &&
          (!origin || r.origin === origin) &&
          (!states?.length || states.includes(r.state)),
      )
      .sort((a, b) => b.created_at - a.created_at)
    const page = paginate(releases, sp)
    return json({
      releases: page.items.map((r) => withReleaseContext(r, persona)),
      total: page.total,
    })
  }),

  demoApi.getRelease(async ({ params, request }) => {
    await demoDelay(150)
    const persona = getDemoPersonaFromRequest(request)
    const release = demoState.releases.find((r) => r.id === params.release_id)
    if (!release || !getDemoProjectRole(persona, release.project_id))
      return demoNotFound('Release')
    return json({
      release: withReleaseContext(release, persona),
      history: demoState.releaseHistory[release.id] ?? [],
    })
  }),

  demoApi.scheduleSubmission(
    scheduleHandler((release, email, at) => {
      release.submission_schedule = {
        id: `subm-${release.id}`,
        submit_at: at,
        status: 'scheduled',
        created_by_email: email,
      }
    }),
  ),

  demoApi.cancelSubmission(
    scheduleHandler((release) => {
      release.submission_schedule = null
    }),
  ),

  demoApi.getReleaseCalendar(async ({ request }) => {
    await demoDelay(200)
    const persona = getDemoPersonaFromRequest(request)
    const query = new URL(request.url).searchParams
    const from = Number(query.get('from'))
    const to = Number(query.get('to'))
    const entries = demoState.releases
      .filter((r) => getDemoProjectRole(persona, r.project_id))
      .flatMap(calendarOf)
      .filter((entry) => entry.at >= from && entry.at < to)
      .toSorted((a, b) => a.at - b.at)
    return json({ entries })
  }),

  ...ACTION_ROUTES.map(([op, action]) =>
    demoApi[op](releaseActionHandler(action)),
  ),
]
