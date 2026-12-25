import { demoApi } from './api'
import * as z from 'zod'
import { demoReadiness } from '../data/readiness'
import { BUILD_IDS } from '../seed'
import { getDemoPersonaFromRequest, getDemoProjectRole } from '../personas'
import { demoState } from '../state'
import { demoRetention } from './testers'
import { FAILURE_HINTS } from './release-freezes'
import { demoNotesForBuild } from './release-notes'
import { demoBuildWorkflow, demoSigningError } from '../pipeline-workflows'
import { demoBuildInsights } from '../data/build-insights'
import { demoLogOf } from '../data/build-logs'
import { failureLine, leadStep, readLog, startedStep } from '../../data/steps'
import { moveFinishing } from '../finishing'
import {
  buildOnly,
  demoDelay,
  demoError,
  demoNotFound,
  findVisibleBuild,
  json,
  nextBuildNumber,
  nowEpoch,
  paginate,
  parseBody,
  projectOnly,
  uid,
} from './helpers'
import type {
  Build,
  BuildReleaseOutcome,
  CreateBuildRequest,
  ReleaseState,
  ReleaseStore,
} from '@oore/client/models'

const approvalDecisionSchema = z.object({ reason: z.string().nullish() })
const createBuildRequestSchema = z.toZod<CreateBuildRequest>()(
  z.object({
    pipeline_id: z.string(),
    branch: z.string().nullish(),
    commit_sha: z.string().nullish(),
    changelog: z.string().nullish(),
    store_notes: z.string().nullish(),
    platforms: z.array(z.enum(['android', 'ios', 'macos'])).nullish(),
    trigger_ref: z.string().nullish(),
    workflow: z.string().nullish(),
    rehearsal: z.boolean().nullish(),
  }),
)
const DEMO_TRIGGER_TYPES = new Set(['manual', 'api', 'schedule'])
const DEMO_TRIGGER_EVENTS = new Set(['push', 'pull_request', 'tag_push'])
const artifactQuerySchema = z.object({ build_ids: z.array(z.string()) })

const RELEASE_OUTCOME_BY_STATE = {
  uploading: 'waiting',
  processing: 'waiting',
  blocked: 'blocked',
  in_review: 'in_review',
  approved: 'approved',
  rejected: 'rejected',
  rolling: 'live',
  paused: 'live',
  halted: 'live',
  complete: 'live',
  failed: 'failed',
} satisfies Record<ReleaseState, BuildReleaseOutcome>

const RELEASE_OUTCOME_URGENCY: Array<BuildReleaseOutcome> = [
  'live',
  'waiting',
  'in_review',
  'approved',
  'failed',
  'rejected',
  'blocked',
]

function demoReleaseOutcome(buildId: string): BuildReleaseOutcome | undefined {
  let outcome: BuildReleaseOutcome | undefined
  for (const r of demoState.releases) {
    if (r.build_id !== buildId) continue
    const next = RELEASE_OUTCOME_BY_STATE[r.state]
    if (
      !outcome ||
      RELEASE_OUTCOME_URGENCY.indexOf(next) >
        RELEASE_OUTCOME_URGENCY.indexOf(outcome)
    ) {
      outcome = next
    }
  }
  return outcome
}

function withBuildContext(build: Build) {
  const project = demoState.projects.find((c) => c.id === build.project_id)
  const pipeline = demoState.pipelines.find((c) => c.id === build.pipeline_id)
  const integrationId = Object.entries(demoState.repositories).find(
    ([, repos]) => repos?.some((r) => r.id === project?.repository_id),
  )?.[0]
  const integration = demoState.integrations.find((c) => c.id === integrationId)
  return {
    ...build,
    release_outcome: demoReleaseOutcome(build.id),
    config_snapshot:
      build.config_snapshot.ui_execution_config || !pipeline
        ? build.config_snapshot
        : {
            ...build.config_snapshot,
            ui_execution_config: pipeline.execution_config,
          },
    context: {
      project_name: project?.name,
      repository_id: project?.repository_id,
      project_avatar_url: project?.repository_avatar_url,
      repository_full_name: project?.repository_full_name,
      repository_provider: integration?.provider,
      repository_host_url: integration?.host_url,
      pipeline_name: pipeline?.name,
      runner_name: demoState.runners.find((r) => r.id === build.runner_id)
        ?.name,
    },
  }
}

const RETRYABLE_STEPS = ['publish-play', 'publish-app-store']
const TERMINAL_STATUSES = new Set([
  'succeeded',
  'failed',
  'canceled',
  'timed_out',
])
const REHEARSED_MAP = new Map([
  ['publish-play', 'rehearse-play'],
  ['publish-app-store', 'rehearse-app-store'],
])

function demoRetryableSteps(build: Build) {
  const steps = build.step_results ?? []
  if (
    !TERMINAL_STATUSES.has(build.status) ||
    !steps.some((s) => s.name === 'artifacts' && s.status === 'succeeded')
  ) {
    return []
  }
  if (build.rehearsal) {
    const retried = demoState.builds
      .filter((o) => o.source_build_id === build.id && o.status !== 'failed')
      .flatMap((o) => o.retry_steps ?? [])
    return RETRYABLE_STEPS.filter(
      (name) =>
        !retried.includes(name) &&
        steps.some(
          (s) => s.name === REHEARSED_MAP.get(name) && s.status === 'succeeded',
        ),
    )
  }
  return RETRYABLE_STEPS.filter((name) =>
    steps.some((s) => s.name === name && s.status !== 'succeeded'),
  )
}

function demoQueue(build: Build) {
  if (build.status !== 'queued' || build.approval?.state === 'pending')
    return undefined
  const queued = demoState.builds.filter(
    (o) =>
      o.status === 'queued' &&
      o.approval?.state !== 'pending' &&
      o.created_at < build.created_at,
  ).length
  const running = demoState.builds.filter((o) => o.status === 'running').length
  return {
    ahead: queued,
    running,
    estimated_wait_seconds: (queued + (running > 0 ? 1 : 0)) * 240,
  }
}

function queueCloneBuild(
  build: Build,
  prefix: string,
  overrides: Partial<Build>,
  eventReason?: string,
) {
  const now = nowEpoch()
  const next: Build = {
    ...build,
    id: uid(prefix),
    status: 'queued',
    trigger_type: 'manual',
    source_build_id: build.id,
    runner_id: undefined,
    started_at: undefined,
    finished_at: undefined,
    exit_code: undefined,
    step_results: undefined,
    queued_at: now,
    created_at: now,
    updated_at: now,
    ...overrides,
  }
  demoState.builds.unshift(next)
  const evt: (typeof demoState.buildEvents)[string] = [
    {
      id: `evt-${next.id}-queued`,
      build_id: next.id,
      to_status: 'queued',
      created_at: next.created_at,
    },
  ]
  if (eventReason) evt[0].reason = eventReason
  demoState.buildEvents[next.id] = evt
  return json({ build: withBuildContext(next) }, 201)
}

const nameOf = (list: Array<{ id: string; name: string }>, id: string) =>
  list.find((item) => item.id === id)?.name.toLowerCase() ?? ''

export const buildHandlers = [
  demoApi.listBuilds(async ({ request }) => {
    await demoDelay(150)
    moveFinishing(nowEpoch())
    const sp = new URL(request.url).searchParams
    const persona = getDemoPersonaFromRequest(request)
    let builds = demoState.builds.filter((b) =>
      getDemoProjectRole(persona, b.project_id),
    )

    const projectId = sp.get('project_id')
    if (projectId) builds = builds.filter((b) => b.project_id === projectId)
    const pipelineId = sp.get('pipeline_id')
    if (pipelineId) builds = builds.filter((b) => b.pipeline_id === pipelineId)
    const workflow = sp.get('workflow')?.trim()
    if (workflow) builds = builds.filter((b) => b.workflow === workflow)
    if (sp.has('status')) {
      const statuses = [
        ...new Set(
          (sp.get('status') ?? '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        ),
      ]
      if (statuses.length > 9)
        return demoError(
          'status accepts at most 9 comma-separated values',
          'invalid_input',
        )
      builds = builds.filter((b) => statuses.includes(b.status))
    }
    const branch = sp.get('branch')
    if (branch) builds = builds.filter((b) => b.branch === branch)
    if (sp.get('mine') === 'true') {
      const pinned = new Set(demoState.favoriteProjects[persona.userId] ?? [])
      builds = builds.filter(
        (b) => b.trigger_actor === persona.email || pinned.has(b.project_id),
      )
    }
    if (sp.has('trigger')) {
      const triggers = (sp.get('trigger') ?? '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
      const unknown = triggers.find(
        (t) => !DEMO_TRIGGER_TYPES.has(t) && !DEMO_TRIGGER_EVENTS.has(t),
      )
      if (unknown)
        return demoError(`unknown trigger '${unknown}'`, 'invalid_input')
      builds = builds.filter((b) =>
        triggers.some((t) =>
          DEMO_TRIGGER_TYPES.has(t)
            ? b.trigger_type === t
            : b.trigger_type === 'webhook' && b.trigger_event === t,
        ),
      )
    }
    const actor = sp.get('actor')?.trim()
    if (actor) builds = builds.filter((b) => b.trigger_actor === actor)
    const createdAfter = sp.get('created_after')
    if (createdAfter)
      builds = builds.filter((b) => b.created_at >= Number(createdAfter))
    const createdBefore = sp.get('created_before')
    if (createdBefore)
      builds = builds.filter((b) => b.created_at < Number(createdBefore))
    const q = sp.get('q')?.trim().toLowerCase()
    if (q) {
      const num = /^#?\d+$/.test(q) ? Number(q.replace('#', '')) : null
      builds = builds.filter(
        (b) =>
          b.build_number === num ||
          b.branch?.toLowerCase().includes(q) ||
          b.commit_sha?.toLowerCase().startsWith(q) ||
          nameOf(demoState.pipelines, b.pipeline_id).includes(q) ||
          nameOf(demoState.projects, b.project_id).includes(q),
      )
    }

    const sort = sp.get('sort')
    const dir = sp.get('direction') === 'asc' ? 1 : -1
    const sortKey = (b: Build): string | null =>
      sort === 'status'
        ? b.status.toLowerCase()
        : sort === 'branch'
          ? (b.branch?.toLowerCase() ?? '')
          : sort === 'project_name'
            ? nameOf(demoState.projects, b.project_id)
            : sort === 'pipeline_name'
              ? nameOf(demoState.pipelines, b.pipeline_id)
              : null
    builds.sort((l, r) => {
      const lk = sortKey(l)
      const rk = sortKey(r)
      const cmp =
        lk !== null && rk !== null
          ? lk.localeCompare(rk)
          : l.created_at - r.created_at
      return (cmp || l.id.localeCompare(r.id)) * dir
    })

    const page = paginate(builds, sp)
    return json({ builds: page.items.map(withBuildContext), total: page.total })
  }),

  demoApi.listBuildActors(async ({ request }) => {
    await demoDelay(100)
    const sp = new URL(request.url).searchParams
    const persona = getDemoPersonaFromRequest(request)
    const projectId = sp.get('project_id')
    const q = sp.get('q')?.trim().toLowerCase()
    const limit = Math.min(Number(sp.get('limit')) || 50, 200)
    const latest = new Map<string, number>()
    for (const b of demoState.builds) {
      const actor = b.trigger_actor
      if (
        !actor ||
        !getDemoProjectRole(persona, b.project_id) ||
        (projectId && b.project_id !== projectId) ||
        (q && !actor.toLowerCase().includes(q))
      ) {
        continue
      }
      latest.set(actor, Math.max(latest.get(actor) ?? 0, b.created_at))
    }
    return json({
      actors: [...latest.entries()]
        .sort(([la, l], [ra, r]) => r - l || la.localeCompare(ra))
        .slice(0, limit)
        .map(([actor]) => actor),
    })
  }),

  demoApi.getBuildInsights(async ({ request }) => {
    await demoDelay(200)
    const sp = new URL(request.url).searchParams
    const persona = getDemoPersonaFromRequest(request)
    const projectId = sp.get('project_id')
    const builds = demoState.builds.filter(
      (b) =>
        getDemoProjectRole(persona, b.project_id) &&
        (!projectId || b.project_id === projectId),
    )
    return json(
      demoBuildInsights({
        builds,
        days: Number(sp.get('days') ?? 7),
        failingLimit: Number(sp.get('failing_limit') ?? 5),
        // These two hold their whole history.
        history: ['portfolio', 'solo', 'team'].includes(demoState.scenario)
          ? []
          : demoState.pipelines,
        now: nowEpoch(),
        offsetMinutes: Number(sp.get('utc_offset_minutes') ?? 0),
        pipelines: demoState.pipelines,
        projects: demoState.projects,
      }),
    )
  }),

  demoApi.getBuild(async ({ params, request }) => {
    await demoDelay(150)
    moveFinishing(nowEpoch(), String(params.build_id))
    const build = findVisibleBuild(request, String(params.build_id))
    if (!build) return demoNotFound('Build')
    return json({
      build: withBuildContext(build),
      retryable_steps: demoRetryableSteps(build),
      retries: demoState.builds
        .filter((o) => o.source_build_id === build.id)
        .map((o) => ({
          id: o.id,
          build_number: o.build_number,
          status: o.status,
          retry_steps: o.retry_steps ?? [],
        })),
      queue: demoQueue(build),
      retention: build.status === 'expired' ? null : demoRetention(build.id),
      release_notes: demoNotesForBuild(build),
      events: demoState.buildEvents[build.id] ?? [
        {
          id: `evt-auto-${build.id}`,
          build_id: build.id,
          to_status: build.status,
          created_at: build.created_at,
        },
      ],
    })
  }),

  demoApi.createBuild(
    projectOnly('builds:write', 400, async ({ request }, projectId) => {
      const persona = getDemoPersonaFromRequest(request)
      const body = await parseBody(request, createBuildRequestSchema)
      const pipeline = demoState.pipelines.find(
        (c) => c.id === body.pipeline_id && c.project_id === projectId,
      )
      if (!pipeline) return demoNotFound('Pipeline')
      const branch = body.branch ?? 'main'
      const ref = body.commit_sha ?? branch
      const planned = demoBuildWorkflow(pipeline, ref, body.workflow)
      if (planned.error) return demoError(planned.error, 'invalid_workflow')
      const signingError = demoSigningError(pipeline, ref, planned.workflow)
      if (signingError) return demoError(signingError, 'invalid_signing')
      const now = nowEpoch()
      const build: Build = {
        id: uid('build-demo-new'),
        project_id: projectId,
        pipeline_id: body.pipeline_id,
        build_number: nextBuildNumber(projectId),
        status: 'queued',
        trigger_type: 'manual',
        trigger_actor: persona.email,
        branch,
        commit_sha: body.commit_sha,
        changelog: body.changelog,
        store_notes: body.store_notes,
        workflow: planned.workflow,
        config_snapshot: body.rehearsal ? { rehearsal: true } : {},
        rehearsal: body.rehearsal ?? undefined,
        queued_at: now,
        created_at: now,
        updated_at: now,
      }
      demoState.builds.unshift(build)
      demoState.buildEvents[build.id] = [
        {
          id: `evt-${build.id}-queued`,
          build_id: build.id,
          to_status: 'queued',
          actor: persona.userId,
          created_at: now,
        },
      ]
      return json({ build: withBuildContext(build) }, 201)
    }),
  ),

  demoApi.cancelBuild(
    buildOnly('builds:cancel', 300, ({ request }, build) => {
      const persona = getDemoPersonaFromRequest(request)
      const fromStatus = build.status
      const now = nowEpoch()
      build.status = 'canceled'
      build.finished_at = now
      build.updated_at = now
      ;(demoState.buildEvents[build.id] ??= []).push({
        id: `evt-${build.id}-canceled-${Date.now()}`,
        build_id: build.id,
        from_status: fromStatus,
        to_status: 'canceled',
        actor: persona.userId,
        created_at: now,
      })
      return json({ build: withBuildContext(build) })
    }),
  ),

  ...(['approve', 'reject'] as const).map((decision) =>
    demoApi[decision === 'approve' ? 'approveBuild' : 'rejectBuild'](
      buildOnly('builds:approve', 300, async ({ request }, build) => {
        if (build.status !== 'queued' || build.approval?.state !== 'pending') {
          return demoError(
            'This build is not waiting for approval',
            'not_awaiting_approval',
            409,
          )
        }
        const persona = getDemoPersonaFromRequest(request)
        const body = approvalDecisionSchema.parse(
          await request.json().catch(() => ({})),
        )
        const reason = body.reason?.trim() || undefined
        const approved = decision === 'approve'
        const now = nowEpoch()
        build.approval = {
          ...build.approval,
          state: approved ? 'approved' : 'rejected',
          decided_by: persona.email,
          decided_at: now,
          reason,
          can_decide: undefined,
        }
        build.updated_at = now
        if (!approved) {
          build.status = 'canceled'
          build.finished_at = now
        }
        const verb = approved ? 'approved' : 'rejected'
        ;(demoState.buildEvents[build.id] ??= []).push({
          id: `evt-${build.id}-${verb}-${Date.now()}`,
          build_id: build.id,
          from_status: 'queued',
          to_status: build.status,
          actor: persona.email,
          reason: `${verb} by ${persona.email}${reason ? `: ${reason}` : ''}`,
          created_at: now,
        })
        return json({ build: withBuildContext(build) })
      }),
    ),
  ),

  demoApi.rerunBuild(
    buildOnly('builds:write', 300, ({ request }, build) =>
      queueCloneBuild(build, 'build-demo-rerun', {
        build_number: nextBuildNumber(build.project_id, build.build_number),
        trigger_event: 'rerun',
        trigger_actor: getDemoPersonaFromRequest(request).email,
      }),
    ),
  ),

  demoApi.retryBuildStep(
    buildOnly('builds:write', 300, async ({ request }, build) => {
      const { step } = await parseBody(request, z.object({ step: z.string() }))
      const retryable = demoRetryableSteps(build)
      const pos = retryable.indexOf(step)
      if (pos < 0)
        return demoError(
          `${step} cannot be retried for this build`,
          'step_not_retryable',
          409,
        )
      const retrySteps = retryable.slice(pos)
      return queueCloneBuild(
        build,
        'build-demo-retry',
        {
          build_number: nextBuildNumber(build.project_id),
          trigger_event: 'retry',
          rehearsal: undefined,
          config_snapshot: { ...build.config_snapshot, rehearsal: undefined },
          retry_steps: retrySteps,
          step_results: undefined,
        },
        `retry of ${retrySteps.join(', ')} from build #${build.build_number}`,
      )
    }),
  ),

  demoApi.keepBuild(
    buildOnly('builds:write', 150, (_context, build) => {
      demoState.keptBuilds.add(build.id)
      return new Response(null, { status: 204 })
    }),
  ),
  demoApi.unkeepBuild(
    buildOnly('builds:write', 150, (_context, build) => {
      demoState.keptBuilds.delete(build.id)
      return new Response(null, { status: 204 })
    }),
  ),

  demoApi.streamBuildLogs(() =>
    demoError('Demo mode: live streaming unavailable', 'demo_mode', 503),
  ),
  demoApi.createStreamToken(async () => {
    await demoDelay(100)
    return demoError('Demo mode: live streaming unavailable', 'demo_mode', 503)
  }),

  demoApi.getBuildLogs(async ({ params, request }) => {
    await demoDelay(200)
    moveFinishing(nowEpoch())
    const buildId = String(params.build_id)
    const build = findVisibleBuild(request, buildId)
    if (!build) return demoNotFound('Build')
    const allLogs = demoState.buildLogs[buildId] ?? demoLogOf(build)
    const sp = new URL(request.url).searchParams
    const after = Number(sp.get('after_sequence') ?? -1)
    const limit = Number(sp.get('limit')) || 1000
    const step = sp.get('step')
    const search = sp.get('search')?.toLowerCase()
    const tail = Number(sp.get('tail'))
    let at: string | undefined
    const matching = allLogs.filter((line) => {
      at = startedStep(line.content) ?? at
      return (
        (!step || at === step) &&
        (!search || line.content.toLowerCase().includes(search))
      )
    })
    const asked = matching.filter((line) => line.sequence > after)
    return json({
      logs: tail ? asked.slice(-tail) : asked.slice(0, limit),
      total: matching.length,
    })
  }),

  demoApi.getBuildFailureHint(async ({ params, request }) => {
    await demoDelay(120)
    const buildId = String(params.build_id)
    const build = findVisibleBuild(request, buildId)
    if (!build) return demoNotFound('Build')
    const known = FAILURE_HINTS.get(buildId)
    if (known) return json({ hint: known })
    const { steps } = readLog(
      demoState.buildLogs[buildId] ?? demoLogOf(build),
      build.step_results ?? [],
    )
    const at = leadStep(steps)
    const line = at && failureLine(at)
    if (!line) return json({ hint: null })
    const said = at.lines.findLast((each) => each.content.includes(line))
    return json({
      hint: {
        category: 'other',
        cause: 'The step stopped at this error.',
        line,
        sequence: said?.sequence ?? 0,
        step: at.name,
      },
    })
  }),

  demoApi.getBuildTestResults(async ({ params, request }) => {
    await demoDelay(150)
    const buildId = String(params.build_id)
    if (!findVisibleBuild(request, buildId)) return demoNotFound('Build')
    return json(
      demoState.buildTests[buildId] ?? { failures: [], history_window: 20 },
    )
  }),

  demoApi.getBuildRehearsal(async ({ params, request }) => {
    await demoDelay(150)
    const build = findVisibleBuild(request, String(params.build_id))
    if (!build) return demoNotFound('Build')
    const stores: Array<ReleaseStore> =
      build.id === BUILD_IDS.rehearsalFailed
        ? ['app_store', 'google_play']
        : ['google_play']
    return json({
      build_id: build.id,
      stores,
      checks: stores.flatMap(demoReadiness),
    })
  }),

  demoApi.getBuildSizeReport(async ({ params, request }) => {
    await demoDelay(150)
    const build = findVisibleBuild(request, String(params.build_id))
    if (!build) return demoNotFound('Build')
    const files = demoState.artifacts[build.id] ?? []
    const MB = 1_048_576
    return json({
      base_branch: 'main',
      baseline: {
        branch: 'main',
        build_id: BUILD_IDS.succeeded2,
        build_number: Math.max(1, build.build_number - 1),
      },
      artifacts: files.map((file, index) => {
        const delta = index === 0 ? Math.round(1.4 * MB) : -Math.round(0.3 * MB)
        return {
          artifact_id: file.id,
          artifact_type: file.artifact_type,
          name: file.name,
          size_bytes: file.file_size ?? 0,
          baseline_name: file.name,
          baseline_size_bytes: (file.file_size ?? 0) - delta,
          delta_bytes: delta,
        }
      }),
    })
  }),

  demoApi.getBuildAnalysis(async ({ params, request }) => {
    await demoDelay(150)
    const build = findVisibleBuild(request, String(params.build_id))
    if (!build) return demoNotFound('Build')
    if (build.id !== BUILD_IDS.succeeded1) return json({ analysis: null })
    return json({
      base_branch: 'main',
      baseline: {
        branch: 'main',
        build_id: BUILD_IDS.succeeded2,
        build_number: build.build_number - 1,
        counts: { errors: 0, warnings: 1, infos: 9 },
      },
      analysis: {
        recorded_at: build.updated_at,
        counts: { errors: 0, warnings: 3, infos: 9 },
        diagnostics: [
          {
            severity: 'warning',
            code: 'unused_import',
            file: 'lib/checkout/promo_field.dart',
            line: 4,
            column: 8,
            message: "Unused import: 'package:intl/intl.dart'",
          },
          {
            severity: 'warning',
            code: 'dead_code',
            file: 'lib/cart/cart_total.dart',
            line: 88,
            column: 5,
            message: 'Dead code',
          },
          {
            severity: 'warning',
            code: 'use_build_context_synchronously',
            file: 'lib/checkout/payment_sheet.dart',
            line: 131,
            column: 22,
            message: "Don't use a BuildContext across an async gap",
          },
        ],
      },
    })
  }),

  demoApi.listArtifacts(async ({ params, request }) => {
    await demoDelay(150)
    const buildId = String(params.build_id)
    if (!findVisibleBuild(request, buildId)) return demoNotFound('Build')
    return json({ artifacts: demoState.artifacts[buildId] ?? [] })
  }),

  demoApi.listBuildArtifacts(async ({ request }) => {
    await demoDelay(150)
    const persona = getDemoPersonaFromRequest(request)
    const body = await parseBody(request, artifactQuerySchema)
    const visible = new Set(
      demoState.builds
        .filter(
          (b) =>
            body.build_ids.includes(b.id) &&
            getDemoProjectRole(persona, b.project_id),
        )
        .map((b) => b.id),
    )
    return json({
      artifacts: [...visible].flatMap((id) => demoState.artifacts[id] ?? []),
    })
  }),
]
