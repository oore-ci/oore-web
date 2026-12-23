import { demoApi } from './api'
import { HttpResponse } from 'msw'
import * as z from 'zod'
import type {
  EffectiveProjectRetentionResponse,
  ProjectRetentionOverride,
  UpdateRetentionPolicyRequest,
} from '@oore/client/models'
import { requireDemoInstancePermission } from '../authorization'
import { demoState } from '../state'
import { PROJECT_IDS, ago } from '../seed'
import {
  demoDelay,
  json,
  nowEpoch,
  parseBody,
  projectOnly,
  projectRead,
} from './helpers'

const retentionPolicyRequestSchema = z.toZod<UpdateRetentionPolicyRequest>()(
  z.object({
    enabled: z.boolean(),
    max_age_days: z.number().nullish(),
    max_builds_per_project: z.number().nullish(),
    max_artifact_size_bytes: z.number().nullish(),
    cleanup_target: z.enum(['artifacts_only', 'full']),
    keep_statuses: z.array(z.string()).optional(),
    artifact_ttl_days: z.number().nullish(),
    dry_run: z.boolean().optional(),
    cleanup_interval_secs: z.number().optional(),
  }),
)

interface Overrides {
  [projectId: string]: ProjectRetentionOverride | undefined
}
/** The shop keeps its files longer than the other apps do. */
const overrides: Overrides = {
  [PROJECT_IDS.flutterShop]: {
    project_id: PROJECT_IDS.flutterShop,
    enabled: true,
    max_age_days: 90,
    updated_at: ago(12 * 86_400),
  },
}

function effective(projectId: string): EffectiveProjectRetentionResponse {
  const global = demoState.retentionPolicy
  const own = overrides[projectId]
  if (!own) return { effective: global, has_override: false }
  return {
    has_override: true,
    override_fields: own,
    effective: {
      ...global,
      enabled: own.enabled ?? global.enabled,
      max_age_days: own.max_age_days ?? global.max_age_days,
      max_builds_per_project:
        own.max_builds_per_project ?? global.max_builds_per_project,
      max_artifact_size_bytes:
        own.max_artifact_size_bytes ?? global.max_artifact_size_bytes,
      cleanup_target: own.cleanup_target ?? global.cleanup_target,
    },
  }
}

const overrideSchema = z.object({
  enabled: z.boolean().nullish(),
  max_age_days: z.number().nullish(),
  max_builds_per_project: z.number().nullish(),
  max_artifact_size_bytes: z.number().nullish(),
  cleanup_target: z.enum(['artifacts_only', 'full']).nullish(),
})

export const retentionHandlers = [
  demoApi.getProjectRetention(projectRead(120, (_, id) => json(effective(id)))),

  demoApi.updateProjectRetention(
    projectOnly('projects:write', 200, async ({ request }, id) => {
      const body = await parseBody(request, overrideSchema)
      overrides[id] = { project_id: id, ...body, updated_at: nowEpoch() }
      return json(effective(id))
    }),
  ),

  demoApi.deleteProjectRetention(
    projectOnly('projects:write', 200, (_, id) => {
      overrides[id] = undefined
      return json(effective(id))
    }),
  ),

  demoApi.getRetentionPolicy(async () => {
    await demoDelay(150)
    return HttpResponse.json({ policy: demoState.retentionPolicy })
  }),

  demoApi.updateRetentionPolicy(async ({ request }) => {
    await demoDelay(300)
    const forbidden = requireDemoInstancePermission(
      request,
      'instance_settings:write',
    )
    if (forbidden) return forbidden
    const body = await parseBody(request, retentionPolicyRequestSchema)
    demoState.retentionPolicy = {
      ...demoState.retentionPolicy,
      ...body,
      updated_at: nowEpoch(),
    }
    return HttpResponse.json({ policy: demoState.retentionPolicy })
  }),

  demoApi.getRetentionLastCleanup(async () => {
    await demoDelay(150)
    return HttpResponse.json({ last_cleanup: demoState.lastCleanup })
  }),
]
