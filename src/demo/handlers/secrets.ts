import { http } from 'msw'
import * as z from 'zod'
import {
  requireDemoInstancePermission,
  requireDemoProjectPermission,
} from '../authorization'
import { demoSecretUses } from '../credentials'
import { demoState, type DemoSecret } from '../state'
import {
  demoDelay,
  demoError,
  demoNotFound,
  forced,
  json,
  nowEpoch,
  parseBody,
  pipelineProjectId,
  requireProjectRead,
  type DemoCtx,
} from './helpers'

const secretInputSchema = z.object({
  name: z.string().optional(),
  value: z.string().min(1),
})

type Scope =
  | { scope: 'instance' }
  | { scope: 'project'; projectId: string }
  | { scope: 'pipeline'; pipelineId: string; projectId: string }

/** A Google service account is told by the email inside it. */
function emailIn(value: string): string | undefined {
  try {
    return z.object({ client_email: z.string() }).parse(JSON.parse(value))
      .client_email
  } catch {
    return undefined
  }
}

const matches = (s: DemoSecret, scope: Scope) =>
  s.scope === scope.scope &&
  (scope.scope === 'instance' ||
    (scope.scope === 'project'
      ? s.project_id === scope.projectId
      : s.pipeline_id === scope.pipelineId))

function resolveScope(params: DemoCtx['params']): Scope | null {
  const projectId = z.string().safeParse(params.projectId).data
  const pipelineId = z.string().safeParse(params.pipelineId).data
  if (pipelineId) {
    const owner = pipelineProjectId(pipelineId)
    return owner ? { scope: 'pipeline', pipelineId, projectId: owner } : null
  }
  return projectId ? { scope: 'project', projectId } : { scope: 'instance' }
}

const scopedSecret =
  (
    write: boolean,
    ms: number,
    fn: (ctx: DemoCtx, scope: Scope) => Response | Promise<Response>,
  ) =>
  async (ctx: DemoCtx) => {
    await demoDelay(ms)
    const scope = resolveScope(ctx.params)
    if (!scope) return demoNotFound('Pipeline')
    const denied =
      scope.scope === 'instance'
        ? requireDemoInstancePermission(
            ctx.request,
            write ? 'instance_settings:write' : 'instance_settings:read',
          )
        : write
          ? requireDemoProjectPermission(
              ctx.request,
              scope.projectId,
              'pipelines:write',
            )
          : requireProjectRead(ctx.request, scope.projectId)
    return denied ?? fn(ctx, scope)
  }

const secretHandlers = (base: string) => [
  http.get(
    `*${base}`,
    scopedSecret(false, 120, (_, scope) =>
      json({ secrets: demoState.secrets.filter((s) => matches(s, scope)) }),
    ),
  ),
  http.post(
    `*${base}`,
    scopedSecret(true, 200, async ({ request }, scope) => {
      const body = await parseBody(request, secretInputSchema)
      const name = body.name?.trim() ?? ''
      if (demoState.secrets.some((s) => s.name === name && matches(s, scope))) {
        return demoError(
          `Secret '${name}' already exists in this scope; rotate it instead`,
          'secret_exists',
          409,
        )
      }
      const now = nowEpoch()
      const secret: DemoSecret = {
        name,
        scope: scope.scope,
        project_id: scope.scope === 'instance' ? undefined : scope.projectId,
        pipeline_id: scope.scope === 'pipeline' ? scope.pipelineId : undefined,
        created_at: now,
        updated_at: now,
        email: emailIn(body.value),
      }
      demoState.secrets.push(secret)
      return json({ secret }, 201)
    }),
  ),
  http.put(
    `*${base}/:name`,
    scopedSecret(true, 200, async ({ params, request }, scope) => {
      const { value } = await parseBody(request, secretInputSchema)
      const secret = demoState.secrets.find(
        (s) => s.name === params.name && matches(s, scope),
      )
      if (!secret) return demoNotFound('Secret')
      secret.updated_at = nowEpoch()
      secret.email = emailIn(value)
      return json({ secret })
    }),
  ),
  http.delete(
    `*${base}/:name`,
    scopedSecret(true, 150, ({ params, request }, scope) => {
      const name = String(params.name)
      const idx = demoState.secrets.findIndex(
        (s) => s.name === name && matches(s, scope),
      )
      if (idx < 0) return demoNotFound('Secret')
      const uses = demoSecretUses(demoState.secrets[idx], true)
      if (uses.length > 0 && !forced(request)) {
        return demoError(
          `${name} is the Google service account for ${uses.map((use) => use.project_name).join(', ')}. Pick another one there first, or delete it anyway with \`force\`: they stop working until they have a new one.`,
          'secret_in_use',
          409,
        )
      }
      demoState.secrets.splice(idx, 1)
      return json({ ok: true })
    }),
  ),
]

export const demoPlayPublishEnabled = (pipelineId: string): boolean =>
  demoState.playConfigs.get(pipelineId)?.config.enabled === true

export const secretHandlersList = [
  ...secretHandlers('/v1/secrets'),
  ...secretHandlers('/v1/projects/:projectId/secrets'),
  ...secretHandlers('/v1/pipelines/:pipelineId/secrets'),
]
