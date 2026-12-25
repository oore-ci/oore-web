// Which pipelines and workflows of the demo sign with a stored identity.
import type {
  SigningIdentity,
  SigningIdentityPipelineUse,
} from '@oore/client/models'
import * as z from 'zod'
import { demoState } from './state'

const pickSchema = z.object({
  enabled: z.boolean().optional(),
  identity_id: z.string().nullish(),
})

export function withUses(identity: SigningIdentity) {
  const pipes = demoState.pipelines.filter(
    (p) => p.project_id === identity.project_id,
  )
  const used_by = pipes.flatMap((p) =>
    (demoState.workflowSettings[p.id] ?? [])
      .filter(
        (e) =>
          e.android_identity_id === identity.id ||
          e.ios_identity_id === identity.id,
      )
      .map((e) => ({
        pipeline_id: p.id,
        pipeline_name: p.name,
        workflow: e.workflow,
      })),
  )
  const used_by_pipelines = pipes.flatMap((p) => {
    const uses: Array<SigningIdentityPipelineUse> = []
    for (const build_type of ['release', 'debug'] as const) {
      const prof = pickSchema.safeParse(
        demoState.androidSigning[p.id]?.[build_type],
      ).data
      if (prof?.enabled && prof.identity_id === identity.id) {
        uses.push({ pipeline_id: p.id, pipeline_name: p.name, build_type })
      }
    }
    const ios = pickSchema.safeParse(demoState.iosSigning[p.id]).data
    if (ios?.enabled && ios.identity_id === identity.id) {
      uses.push({ pipeline_id: p.id, pipeline_name: p.name })
    }
    return uses
  })
  return { ...identity, used_by, used_by_pipelines }
}

/** Pipelines that picked it sign no more until they have another. */
export function stopSigningWith(identity: SigningIdentity) {
  for (const pipeline of demoState.pipelines) {
    if (pipeline.project_id !== identity.project_id) continue
    const android = demoState.androidSigning[pipeline.id]
    for (const build_type of ['release', 'debug'] as const) {
      const picked = pickSchema.safeParse(android?.[build_type]).data
      if (android && picked?.identity_id === identity.id) {
        android[build_type] = { build_type, enabled: false }
      }
    }
    if (demoState.iosSigning[pipeline.id]?.identity_id === identity.id) {
      delete demoState.iosSigning[pipeline.id]
    }
    for (const entry of demoState.workflowSettings[pipeline.id] ?? []) {
      if (entry.android_identity_id === identity.id)
        entry.android_identity_id = null
      if (entry.ios_identity_id === identity.id) entry.ios_identity_id = null
    }
  }
}
