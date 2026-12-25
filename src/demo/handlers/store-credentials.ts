import * as z from 'zod'
import type { AppStoreConnectKeySummary } from '@oore/client/models'
import {
  requireDemoInstancePermission,
  requireDemoProjectPermission,
} from '../authorization'
import { demoKeyUses } from '../credentials'
import { demoState, type DemoAppStoreConnectKey } from '../state'
import { demoApi } from './api'
import {
  nowEpoch,
  demoDelay,
  demoError,
  demoNotFound,
  forced,
  json,
  safeParseBody,
} from './helpers'

const signsWith = (pipelineId: string, keyId: string) =>
  demoState.iosSigning[pipelineId]?.shared_api_key_id === keyId

/** An app's own key is its maintainers' to change, any other an admin's. */
const mayChange = (request: Request, projectId: string | null | undefined) =>
  projectId
    ? requireDemoProjectPermission(request, projectId, 'pipelines:write')
    : requireDemoInstancePermission(request, 'instance_settings:write')

export function demoSharedKeySummary(
  id: string,
): AppStoreConnectKeySummary | undefined {
  const key = demoState.appStoreConnectKeys.find((c) => c.id === id)
  return key
    ? {
        ...key,
        pipeline_count: demoState.pipelines.filter((each) =>
          signsWith(each.id, id),
        ).length,
      }
    : undefined
}

const identifier = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9-]+$/)
const createSchema = z.object({
  name: z.string().trim().min(1).max(64),
  key_id: identifier,
  issuer_id: identifier,
  private_key_base64: z.string().min(1),
  project_id: z.string().optional(),
})
const updateSchema = createSchema.partial()
const BAD_KEY_MSG = 'Check the Key ID, Issuer ID and .p8'

export const storeCredentialHandlers = [
  demoApi.listAppStoreConnectKeys(async () => {
    await demoDelay(120)
    return json({
      keys: demoState.appStoreConnectKeys
        .filter((k) => !k.project_id)
        .map((k) => demoSharedKeySummary(k.id)!),
    })
  }),

  demoApi.createAppStoreConnectKey(async ({ request }) => {
    await demoDelay(250)
    const parsed = await safeParseBody(
      request,
      createSchema,
      'invalid_input',
      BAD_KEY_MSG,
    )
    if ('error' in parsed) return parsed.error
    const { name, key_id, issuer_id, project_id } = parsed.data
    const denied = mayChange(request, project_id)
    if (denied) return denied
    const taken = demoState.appStoreConnectKeys.some(
      (key) => key.name === name && key.project_id === project_id,
    )
    if (taken) {
      return demoError(
        `A key named '${name}' already exists`,
        'key_exists',
        409,
      )
    }
    const now = nowEpoch()
    const key: DemoAppStoreConnectKey = {
      id: crypto.randomUUID(),
      name,
      project_id,
      key_id,
      issuer_id,
      created_at: now,
      updated_at: now,
    }
    demoState.appStoreConnectKeys.push(key)
    return json({ key: demoSharedKeySummary(key.id) }, 201)
  }),

  demoApi.updateAppStoreConnectKey(async ({ params, request }) => {
    await demoDelay(250)
    const key = demoState.appStoreConnectKeys.find((c) => c.id === params.id)
    if (!key) return demoNotFound('App Store Connect key')
    const denied = mayChange(request, key.project_id)
    if (denied) return denied
    const parsed = await safeParseBody(
      request,
      updateSchema,
      'invalid_input',
      BAD_KEY_MSG,
    )
    if ('error' in parsed) return parsed.error
    key.name = parsed.data.name ?? key.name
    key.key_id = parsed.data.key_id ?? key.key_id
    key.issuer_id = parsed.data.issuer_id ?? key.issuer_id
    key.updated_at = nowEpoch()
    return json({ key: demoSharedKeySummary(key.id) })
  }),

  demoApi.deleteAppStoreConnectKey(async ({ params, request }) => {
    await demoDelay(200)
    const key = demoState.appStoreConnectKeys.find((c) => c.id === params.id)
    if (!key) return demoNotFound('App Store Connect key')
    const denied = mayChange(request, key.project_id)
    if (denied) return denied
    const uses = [
      ...demoKeyUses(key.id).map((use) => use.project_name),
      ...demoState.pipelines
        .filter((each) => signsWith(each.id, key.id))
        .map((each) => each.name),
    ]
    if (uses.length > 0 && !forced(request)) {
      return demoError(
        `${key.name} is in use by ${uses.join(', ')}. Pick another key there first, or delete it anyway with \`force\`.`,
        'key_in_use',
        409,
      )
    }
    for (const [projectId, saved] of demoState.appStoreConnections) {
      if (saved.key_id === key.id)
        demoState.appStoreConnections.delete(projectId)
    }
    for (const saved of Object.values(demoState.iosSigning)) {
      if (saved?.shared_api_key_id === key.id) saved.shared_api_key_id = null
    }
    demoState.appStoreConnectKeys = demoState.appStoreConnectKeys.filter(
      (each) => each !== key,
    )
    return json({ ok: true })
  }),
]
