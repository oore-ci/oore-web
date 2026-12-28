// What the demo has stored for its apps and its organization, and what uses
// each: the same rules the daemon follows.
import type { Credential, CredentialUse } from '@oore/client/models'
import { stopSigningWith, withUses } from './signing-uses'
import { demoState, type DemoSecret } from './state'

/**
 * The narrowest secret of that name an app, or one of its pipelines, sees. A
 * connection holds the ID of the one it picked.
 */
function resolve(
  name: string,
  projectId: string,
  without?: DemoSecret,
): DemoSecret | undefined {
  const seen = demoState.secrets.filter(
    (secret) =>
      (secret.name === name || secret.id === name) && secret !== without,
  )
  return (
    seen.find(
      (secret) => secret.scope === 'project' && secret.project_id === projectId,
    ) ?? seen.find((secret) => secret.scope === 'instance')
  )
}

/** The Google account an app reads by that name, or nothing. */
export const demoAccountEmail = (
  name: string,
  projectId: string,
): string | undefined => resolve(name, projectId)?.email

/** What a connection says of the account it holds. */
export function demoAccount(reference: string, projectId: string) {
  const secret = resolve(reference, projectId)
  return {
    service_account_secret: secret?.name ?? reference,
    service_account_secret_present: secret !== undefined,
    credential_id: secret?.id,
    account: secret?.email,
    shared: secret?.scope === 'instance',
  }
}

const projectName = (id: string): string =>
  demoState.projects.find((project) => project.id === id)?.name ?? id

const accountsInUse = () => [
  ...[...demoState.playConnections].map(([projectId, saved]) => ({
    projectId,
    name: saved.service_account_secret,
    purpose: 'google_play' as const,
  })),
  ...[...demoState.firebase].map(([projectId, saved]) => ({
    projectId,
    name: saved.service_account_secret,
    purpose: 'firebase' as const,
  })),
]

const secretUses = (secret: DemoSecret): Array<CredentialUse> =>
  accountsInUse()
    .filter((use) => resolve(use.name, use.projectId) === secret)
    .map((use) => ({
      purpose: use.purpose,
      project_id: use.projectId,
      project_name: projectName(use.projectId),
    }))

const pipelineName = (id: string | null | undefined) =>
  demoState.pipelines.find((pipeline) => pipeline.id === id)?.name

const signing = (pipelineId: string): Array<CredentialUse> => {
  const pipeline = demoState.pipelines.find((each) => each.id === pipelineId)
  return pipeline
    ? [
        {
          purpose: 'signing',
          project_id: pipeline.project_id,
          project_name: projectName(pipeline.project_id),
          pipeline_id: pipeline.id,
          pipeline_name: pipeline.name,
        },
      ]
    : []
}

const keyUses = (keyId: string): Array<CredentialUse> => [
  ...[...demoState.appStoreConnections]
    .filter(([, saved]) => saved.key_id === keyId)
    .map(([projectId]) => ({
      purpose: 'app_store' as const,
      project_id: projectId,
      project_name: projectName(projectId),
    })),
  ...Object.entries(demoState.iosSigning)
    .filter(([, saved]) => saved?.shared_api_key_id === keyId)
    .flatMap(([pipelineId]) => signing(pipelineId)),
]

const editor = (id: string) => demoState.keyEditors.get(id) ?? 'Alex Chen'

/** The workflow files whose builds would get this one. */
const mentions = (name: string, reads: (projectId: string) => boolean) =>
  demoState.keyMentions
    .filter((each) => each.name === name && reads(each.project_id))
    .map(({ path, project_id }) => ({
      path,
      project_id,
      project_name: projectName(project_id),
    }))

function stored(): Array<Credential> {
  return [
    ...demoState.secrets
      .map((secret): Credential => ({
        id: secret.id,
        kind: secret.email ? 'google_service_account' : 'secret',
        scope: secret.scope,
        name: secret.name,
        project_id: secret.project_id,
        pipeline_id: secret.pipeline_id,
        pipeline_name: pipelineName(secret.pipeline_id),
        detail: secret.email,
        used_by: secretUses(secret),
        named_in: mentions(
          secret.name,
          (projectId) => resolve(secret.name, projectId) === secret,
        ),
        created_at: secret.created_at,
        updated_at: secret.updated_at,
      }))
      .toSorted((a, b) => a.name.localeCompare(b.name)),
    ...demoState.appStoreConnectKeys.map((key): Credential => ({
      id: key.id,
      kind: 'app_store_connect_key',
      scope: key.project_id ? 'project' : 'instance',
      name: key.name,
      project_id: key.project_id,
      detail: key.key_id,
      issuer_id: key.issuer_id,
      used_by: keyUses(key.id),
      named_in: mentions(
        key.name,
        (projectId) => !key.project_id || key.project_id === projectId,
      ),
      created_at: key.created_at,
      updated_at: key.updated_at,
    })),
    ...demoState.signingIdentities.map((identity): Credential => {
      const { used_by, used_by_pipelines } = withUses(identity)
      const pipelines = [...used_by, ...used_by_pipelines].map(
        (use) => use.pipeline_id,
      )
      return {
        id: identity.id,
        kind: identity.kind,
        scope: 'project',
        name: identity.name,
        project_id: identity.project_id,
        detail: identity.key_alias ?? identity.team_id,
        expires_at: identity.expires_at,
        used_by: [...new Set(pipelines)].flatMap(signing),
        named_in: mentions(
          identity.name,
          (projectId) => projectId === identity.project_id,
        ),
        created_at: identity.created_at,
        updated_at: identity.updated_at,
      }
    }),
  ].map((credential) => ({
    ...credential,
    project_name: credential.project_id && projectName(credential.project_id),
    updated_by: editor(credential.id),
  }))
}

/** Everything an app can use; with no app, what is shared, or every key. */
export function demoCredentials(
  projectId: string | undefined,
  apps = false,
): Array<Credential> {
  const known = new Set(demoState.projects.map((project) => project.id))
  const seen = stored().filter(
    ({ project_id }) => !project_id || known.has(project_id),
  )
  if (projectId === undefined) {
    return apps ? seen : seen.filter((each) => each.scope === 'instance')
  }
  const own = demoState.secrets.filter(
    (secret) => secret.scope === 'project' && secret.project_id === projectId,
  )
  return seen
    .filter(
      (each) => each.scope === 'instance' || each.project_id === projectId,
    )
    .map((each) => ({
      ...each,
      overridden:
        each.scope === 'instance' &&
        each.kind !== 'app_store_connect_key' &&
        own.some((secret) => secret.name === each.name),
      used_by: each.used_by?.filter((use) => use.project_id === projectId),
      named_in: each.named_in?.filter((file) => file.project_id === projectId),
    }))
}

/** What stops once it is gone; another secret of its name can take over. */
export function demoUsesLost(credential: Credential): Array<CredentialUse> {
  const secret = demoState.secrets.find((each) => each.id === credential.id)
  return (credential.used_by ?? []).filter(
    (use) => !secret || !resolve(secret.name, use.project_id, secret),
  )
}

/** Takes it from one app, or from all, and says from what. */
export function detachDemoCredential(
  credential: Credential,
  projectId: string | undefined,
): Array<CredentialUse> {
  const removed = (credential.used_by ?? []).filter(
    (use) => projectId === undefined || use.project_id === projectId,
  )
  for (const use of removed) {
    if (use.purpose === 'google_play')
      demoState.playConnections.delete(use.project_id)
    if (use.purpose === 'firebase') demoState.firebase.delete(use.project_id)
    if (use.purpose === 'app_store')
      demoState.appStoreConnections.delete(use.project_id)
    const ios = use.pipeline_id && demoState.iosSigning[use.pipeline_id]
    if (ios && ios.shared_api_key_id === credential.id)
      ios.shared_api_key_id = null
  }
  const identity = demoState.signingIdentities.find(
    (each) => each.id === credential.id,
  )
  if (identity && removed.length > 0) stopSigningWith(identity)
  return removed
}

export function deleteDemoCredential({ id }: Credential): void {
  demoState.secrets = demoState.secrets.filter((each) => each.id !== id)
  demoState.appStoreConnectKeys = demoState.appStoreConnectKeys.filter(
    (each) => each.id !== id,
  )
  demoState.signingIdentities = demoState.signingIdentities.filter(
    (each) => each.id !== id,
  )
}

/** `owner`: the app that keeps it, `null` for everyone, or nothing new. */
export function changeDemoCredential(
  credential: Credential,
  name: string,
  owner: string | null | undefined,
): void {
  const now = Math.floor(Date.now() / 1000)
  const secret = demoState.secrets.find((each) => each.id === credential.id)
  if (secret) {
    // What reads it by name follows the new one.
    for (const { project_id, purpose } of credential.used_by ?? []) {
      const saved =
        purpose === 'firebase'
          ? demoState.firebase.get(project_id)
          : demoState.playConnections.get(project_id)
      if (saved && saved.service_account_secret !== credential.id)
        saved.service_account_secret = name
    }
    if (owner !== undefined) {
      secret.scope = owner === null ? 'instance' : 'project'
      secret.project_id = owner ?? undefined
    }
  }
  const key = demoState.appStoreConnectKeys.find(
    (each) => each.id === credential.id,
  )
  if (key && owner !== undefined) key.project_id = owner ?? undefined
  const identity = demoState.signingIdentities.find(
    (each) => each.id === credential.id,
  )
  for (const one of [secret, key, identity]) {
    if (!one) continue
    one.name = name
    one.updated_at = now
  }
}
