import { demoReadiness } from '../data/readiness'
import { demoApi } from './api'
import * as z from 'zod'
import { getDemoPersonaFromRequest, getDemoProjectRole } from '../personas'
import { demoState } from '../state'
import { demoPipelineWorkflows } from '../pipeline-workflows'
import {
  demoRepositoryConfigFiles,
  withDemoHealth,
} from '../repository-config-files'
import {
  nowEpoch,
  deleteBuildsFor,
  demoDelay,
  demoNotFound,
  json,
  parseBody,
  pipelineOnly,
  projectOnly,
  projectRead,
  refuseWhileReleasing,
  uid,
} from './helpers'
import type {
  CreatePipelineRequest,
  ExportPipelineYamlRequest,
  Pipeline,
  UpdatePipelineRequest,
} from '@oore/client/models'

const strs = z.array(z.string())
const executionConfigSchema = z.object({
  platforms: z.array(z.enum(['android', 'ios', 'macos'])),
  flutter_version: z.string().nullish(),
  commands: z.object({ pre_build: strs, build: strs, post_build: strs }),
  platform_build_args: z
    .object({ android: strs, ios: strs, macos: strs })
    .optional(),
  platform_commands: z
    .object({
      android: z.string().nullish(),
      ios: z.string().nullish(),
      macos: z.string().nullish(),
    })
    .optional(),
  env: z.array(z.object({ key: z.string(), value: z.string() })).optional(),
  artifact_patterns: strs,
  build_number_offset: z.number().int().optional(),
  runs_on: strs.optional(),
  isolation: z.enum(['host', 'vm']).optional(),
})
const pipelineFields = {
  config_path: z.string().nullish(),
  execution_config: executionConfigSchema.nullish(),
  trigger_config: z
    .object({
      events: strs,
      branches: strs,
      tags: strs.optional(),
      paths: strs.optional(),
      paths_ignore: strs.optional(),
      schedules: z
        .array(z.object({ cron: z.string(), branch: z.string().nullish() }))
        .optional(),
    })
    .nullish(),
  concurrency: z
    .object({
      cancel_previous: z.boolean(),
      max_concurrent: z.number().nullish(),
    })
    .nullish(),
  timeout_minutes: z.number().int().nullish(),
  approval: z
    .object({
      required: z.boolean(),
      events: strs.optional(),
      expires_after_hours: z.number().int().min(0).nullish(),
    })
    .nullish(),
  size_budget: z
    .object({
      mode: z.enum(['warn', 'fail']),
      rules: z.array(
        z.object({
          kind: z.string(),
          max_bytes: z.number().nullish(),
          max_increase_bytes: z.number().nullish(),
          max_increase_percent: z.number().nullish(),
        }),
      ),
    })
    .nullish(),
  workflow: z.string().nullish(),
}
const createPipelineSchema = z.toZod<CreatePipelineRequest>()(
  z.object({ name: z.string(), ...pipelineFields }),
)
const updatePipelineSchema = z.toZod<UpdatePipelineRequest>()(
  z.object({
    name: z.string().nullish(),
    enabled: z.boolean().nullish(),
    ...pipelineFields,
  }),
)

export const demoAppStorePublishEnabled = (pipelineId: string): boolean =>
  demoState.appStoreConfigs.get(pipelineId)?.config.enabled === true

function findVisiblePipeline(request: Request, pipelineId: string) {
  const pipeline = demoState.pipelines.find((p) => p.id === pipelineId)
  return pipeline &&
    getDemoProjectRole(getDemoPersonaFromRequest(request), pipeline.project_id)
    ? pipeline
    : null
}

/** As the daemon does for an app that takes a pipeline for each new file. */
function addFoundPipelines(projectId: string) {
  const project = demoState.projects.find((app) => app.id === projectId)
  if (!project?.auto_add_pipelines) return
  for (const file of demoRepositoryConfigFiles(projectId).files) {
    if (!file.valid || file.pipelines.length > 0) continue
    demoState.pipelines.unshift(
      newPipeline(projectId, {
        name: file.suggested_name,
        config_path: file.path,
      }),
    )
  }
}

const newPipeline = (
  projectId: string,
  body: CreatePipelineRequest,
): Pipeline => {
  const now = nowEpoch()
  return {
    id: uid('pipe-demo-new'),
    project_id: projectId,
    name: body.name,
    config_path: body.config_path ?? '.oore.yaml',
    execution_config: body.execution_config ?? {
      platforms: ['android'],
      commands: { pre_build: [], build: [], post_build: [] },
      artifact_patterns: [],
    },
    trigger_config: body.trigger_config ?? { events: [], branches: [] },
    concurrency: body.concurrency ?? {
      cancel_previous: false,
      max_concurrent: null,
    },
    timeout_minutes: body.timeout_minutes ?? 60,
    approval: body.approval ?? { required: false, events: [] },
    size_budget: body.size_budget ?? { mode: 'warn', rules: [] },
    workflow: body.workflow ?? null,
    enabled: true,
    created_at: now,
    updated_at: now,
  }
}

export const pipelineHandlers = [
  demoApi.listPipelines(
    projectRead(150, (_, projectId) => {
      const pipelines = demoState.pipelines
        .filter((p) => p.project_id === projectId)
        .toSorted(
          (l, r) => r.created_at - l.created_at || r.id.localeCompare(l.id),
        )
      return json({
        pipelines: pipelines.map(withDemoHealth),
        total: pipelines.length,
      })
    }),
  ),

  demoApi.listRepositoryConfigFiles(
    projectRead(150, (_, projectId) =>
      json(demoRepositoryConfigFiles(projectId)),
    ),
  ),

  demoApi.refreshRepositoryConfigFiles(
    projectRead(600, (_, projectId) => {
      addFoundPipelines(projectId)
      return json({
        ...demoRepositoryConfigFiles(projectId),
        scanned_at: nowEpoch(),
      })
    }),
  ),

  demoApi.listPipelineWorkflows(async ({ params, request }) => {
    await demoDelay(200)
    const pipeline = findVisiblePipeline(request, String(params.pipeline_id))
    if (!pipeline) return demoNotFound('Pipeline')
    return json(
      demoPipelineWorkflows(
        pipeline,
        new URL(request.url).searchParams.get('ref'),
      ),
    )
  }),

  demoApi.getPipeline(async ({ params, request }) => {
    await demoDelay(150)
    const pipeline = findVisiblePipeline(request, String(params.pipeline_id))
    if (!pipeline) return demoNotFound('Pipeline')
    return json({
      pipeline: withDemoHealth(pipeline),
      build_count: demoState.builds.filter((b) => b.pipeline_id === pipeline.id)
        .length,
    })
  }),

  demoApi.createPipeline(
    projectOnly('pipelines:write', 300, async ({ request }, projectId) => {
      const body = await parseBody(request, createPipelineSchema)
      const pipeline = newPipeline(projectId, body)
      demoState.pipelines.unshift(pipeline)
      return json({ pipeline: withDemoHealth(pipeline) }, 201)
    }),
  ),

  demoApi.updatePipeline(
    pipelineOnly('pipelines:write', 200, async ({ request }, id) => {
      const body = await parseBody(request, updatePipelineSchema)
      const pipeline = demoState.pipelines.find((p) => p.id === id)
      if (!pipeline) return demoNotFound('Pipeline')
      Object.assign(pipeline, body, {
        updated_at: nowEpoch(),
      })
      return json({ pipeline: withDemoHealth(pipeline) })
    }),
  ),

  demoApi.deletePipeline(
    pipelineOnly('pipelines:delete', 200, (_, id) => {
      const refused = refuseWhileReleasing(
        'a pipeline',
        (b) => b.pipeline_id === id,
      )
      if (refused) return refused
      demoState.pipelines = demoState.pipelines.filter((p) => p.id !== id)
      deleteBuildsFor((b) => b.pipeline_id === id)
      delete demoState.androidSigning[id]
      return json({ ok: true })
    }),
  ),

  demoApi.exportPipelineYaml(async ({ request }) => {
    await demoDelay(250)
    const { execution_config, trigger_config }: ExportPipelineYamlRequest =
      await request.json()
    const branches = trigger_config?.branches ?? []
    const steps = execution_config.commands.build ?? []
    return json({
      valid: true,
      errors: [],
      notes: [],
      warnings: [],
      yaml: [
        'version: 2',
        'on:',
        `  push: { branches: [${branches.join(', ')}] }`,
        'jobs:',
        '  build:',
        `    platforms: [${execution_config.platforms.join(', ')}]`,
        '    steps:',
        ...steps.map((step) => `      - run: ${step}`),
        '',
      ].join('\n'),
    })
  }),

  demoApi.getPipelinePublishReadiness(
    pipelineOnly('pipelines:write', 500, (_, id) => {
      const pipeline = demoState.pipelines.find((each) => each.id === id)
      const platforms = pipeline?.execution_config.platforms ?? []
      return json({
        checked_at: nowEpoch(),
        pipeline_id: id,
        preflight: 'auto',
        items: [
          ...(platforms.includes('ios') ? demoReadiness('app_store') : []),
          ...(platforms.includes('android')
            ? demoReadiness('google_play')
            : []),
        ],
      })
    }),
  ),
]
