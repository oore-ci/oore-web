import { demoApi } from './api'
import { HttpResponse, http } from 'msw'
import * as z from 'zod'
import { demoState } from '../state'
import {
  nowEpoch,
  demoDelay,
  demoNotFound,
  instanceOnly,
  json,
  matchesQuery,
  paginate,
  parseBody,
} from './helpers'

const updateRunnerSchema = z.object({
  name: z.string().optional(),
  custom_labels: z.array(z.string()).optional(),
  max_concurrent_builds: z.number().int().min(1).max(8).optional(),
})

export const runnerHandlers = [
  demoApi.listRunners(async ({ request }) => {
    await demoDelay(150)
    const sp = new URL(request.url).searchParams
    const query = sp.get('q')
    const sort = sp.get('sort') ?? 'created_at'
    const dir = sp.get('direction') === 'asc' ? 1 : -1
    const sortVal = (r: (typeof demoState.runners)[number]) =>
      String(
        (sort === 'name'
          ? r.name
          : sort === 'status'
            ? r.status
            : sort === 'last_heartbeat_at'
              ? r.last_heartbeat_at
              : r.created_at) ?? '',
      )
    const runners = demoState.runners
      .filter((r) =>
        matchesQuery(query, [r.id, r.name, r.status, r.registered_by]),
      )
      .sort((a, b) => dir * sortVal(a).localeCompare(sortVal(b)))
    const page = paginate(runners, sp, 20, 100)
    const online = demoState.runners.filter(
      (r) => r.status === 'online' || r.status === 'busy',
    ).length
    const queued = demoState.builds.filter((b) => b.status === 'queued').length
    return json({
      runners: page.items,
      total: page.total,
      online_total: online,
      queued_total: queued,
      unmatched_queued_total: online === 0 ? queued : 0,
    })
  }),

  demoApi.createRunnerInvite(
    instanceOnly('runners:write', 200, () =>
      json({
        code: 'oore_join_7f3a9c51e2b84d06c19e40ab',
        expires_at: nowEpoch() + 3600,
      }),
    ),
  ),

  demoApi.getRunner(async ({ params }) => {
    await demoDelay(150)
    const runner = demoState.runners.find((r) => r.id === params.runner_id)
    return runner ? json({ runner }) : demoNotFound('Runner')
  }),

  demoApi.deleteRunner(
    instanceOnly('runners:write', 200, ({ params }) => {
      const idx = demoState.runners.findIndex((r) => r.id === params.runner_id)
      if (idx === -1) return demoNotFound('Runner')
      demoState.runners.splice(idx, 1)
      return new HttpResponse(null, { status: 204 })
    }),
  ),

  demoApi.updateRunner(
    instanceOnly('runners:write', 200, async ({ params, request }) => {
      const body = await parseBody(request, updateRunnerSchema)
      const runner = demoState.runners.find((r) => r.id === params.runner_id)
      if (!runner) return demoNotFound('Runner')
      if (body.custom_labels) {
        const prev = new Set(runner.custom_labels ?? [])
        const detected = (runner.labels ?? []).filter((l) => !prev.has(l))
        runner.labels = [...new Set([...detected, ...body.custom_labels])].sort(
          (a, b) => a.localeCompare(b),
        )
      }
      Object.assign(runner, body, { updated_at: nowEpoch() })
      return json({ runner })
    }),
  ),

  http.post(
    '*/v1/runners/:runner_id/caches/purge',
    instanceOnly('runners:write', 200, ({ params }) => {
      const runner = demoState.runners.find((r) => r.id === params.runner_id)
      if (!runner) return demoNotFound('Runner')
      const now = nowEpoch()
      Object.assign(runner, { cache_purge_requested_at: now, updated_at: now })
      return json({ runner })
    }),
  ),
]
