import * as z from 'zod'
import {
  requireDemoInstancePermission,
  requireDemoProjectPermission,
} from '../authorization'
import {
  changeDemoCredential,
  deleteDemoCredential,
  demoCredentials,
  demoUsesLost,
  detachDemoCredential,
} from '../credentials'
import { getDemoPersonaFromRequest } from '../personas'
import { demoState } from '../state'
import { startDemoRead } from '../store-reads'
import { demoApi } from './api'
import {
  demoDelay,
  demoError,
  demoNotFound,
  instanceOnly,
  json,
  parseBody,
  projectOnly,
} from './helpers'

/** An app's own key is its maintainers' to change, any other an admin's. */
export const mayChange = (
  request: Request,
  projectId: string | null | undefined,
) =>
  projectId
    ? requireDemoProjectPermission(request, projectId, 'pipelines:write')
    : requireDemoInstancePermission(request, 'instance_settings:write')

/** Its page says who changed a key last. */
export function changedKey(request: Request, id: string) {
  const { userId, email } = getDemoPersonaFromRequest(request)
  const user = demoState.users.find((each) => each.id === userId)
  demoState.keyEditors.set(id, user?.display_name ?? email)
}

const find = (id: string) =>
  demoCredentials(undefined, true).find((each) => each.id === id)

const IN_USE = {
  android_keystore: 'identity_in_use',
  app_store_connect_key: 'key_in_use',
  google_service_account: 'secret_in_use',
  ios_distribution: 'identity_in_use',
  secret: 'secret_in_use',
}

/** Deletes a key, unless an app still uses it. */
export function releaseKey(id: string): Response {
  const credential = find(id)
  if (!credential) return demoNotFound('Credential')
  const uses = demoUsesLost(credential)
  if (uses.length > 0) {
    const names = [...new Set(uses.map((use) => use.project_name))]
    return demoError(
      `${credential.name} is in use: ${names.join(', ')}. Remove it there first, then it can be deleted.`,
      IN_USE[credential.kind],
      409,
    )
  }
  deleteDemoCredential(credential)
  return json({ ok: true })
}

const detachSchema = z.object({
  project_id: z.string().nullish(),
  delete_unused: z.boolean().nullish(),
})
const updateSchema = z.object({
  name: z.string().trim().min(1).nullish(),
  shared: z.boolean().nullish(),
  project_id: z.string().nullish(),
})

export const credentialHandlers = [
  demoApi.listInstanceCredentials(
    instanceOnly('instance_settings:read', 150, ({ request }) =>
      json({
        credentials: demoCredentials(
          undefined,
          new URL(request.url).searchParams.get('apps') === 'true',
        ),
      }),
    ),
  ),
  demoApi.listProjectCredentials(
    projectOnly('pipelines:write', 150, (_, projectId) =>
      json({ credentials: demoCredentials(projectId) }),
    ),
  ),
  demoApi.updateCredential(async ({ params, request }) => {
    await demoDelay(250)
    const credential = find(String(params.id))
    if (!credential) return demoNotFound('Credential')
    const body = await parseBody(request, updateSchema)
    const owner = body.shared ? null : (body.project_id ?? undefined)
    const denied =
      mayChange(request, credential.project_id) ??
      (owner === undefined ? null : mayChange(request, owner))
    if (denied) return denied
    const elsewhere = (credential.used_by ?? []).filter(
      (use) => owner && use.project_id !== owner,
    )
    if (elsewhere.length > 0) {
      const names = [...new Set(elsewhere.map((use) => use.project_name))]
      return demoError(
        `It cannot belong to one app while others use it: ${names.join(', ')}. Remove it there first.`,
        'credential_in_use',
        409,
      )
    }
    const name = body.name ?? credential.name
    const home = owner === undefined ? (credential.project_id ?? null) : owner
    const taken = demoCredentials(undefined, true).some(
      (each) =>
        each.id !== credential.id &&
        each.kind === credential.kind &&
        each.name === name &&
        (each.project_id ?? null) === home &&
        (each.pipeline_id ?? null) === (credential.pipeline_id ?? null),
    )
    if (taken)
      return demoError(`'${name}' already exists there`, 'name_taken', 409)
    changeDemoCredential(credential, name, owner)
    changedKey(request, credential.id)
    return json({ ok: true })
  }),
  demoApi.detachCredential(async ({ params, request }) => {
    await demoDelay(200)
    const credential = find(String(params.id))
    if (!credential) return demoNotFound('Credential')
    const { delete_unused, project_id } = await parseBody(request, detachSchema)
    // Who runs an app may stop it from using a shared key.
    const denied = mayChange(request, credential.project_id ?? project_id)
    if (denied) return denied
    const removed = detachDemoCredential(credential, project_id ?? undefined)
    for (const use of removed) startDemoRead(use.project_id)
    const deleted =
      delete_unused === true &&
      Boolean(credential.project_id) &&
      find(credential.id)?.used_by?.length === 0
    if (deleted) deleteDemoCredential(credential)
    return json({ removed, deleted })
  }),
  demoApi.deleteCredential(async ({ params, request }) => {
    await demoDelay(200)
    const credential = find(String(params.id))
    if (!credential) return demoNotFound('Credential')
    return (
      mayChange(request, credential.project_id) ?? releaseKey(credential.id)
    )
  }),
]
