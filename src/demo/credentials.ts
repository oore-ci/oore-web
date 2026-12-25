// What the demo has stored for its apps and its organization, and what uses
// each: the same rules the daemon follows.
import type {
  Credential,
  CredentialUse,
  SecretSummary,
  SigningIdentity,
} from '@oore/client/models'
import { demoState, type DemoSecret } from './state'

/** The narrowest secret of that name an app, or one of its pipelines, sees. */
function resolve(
  name: string,
  projectId: string,
  without?: DemoSecret,
): DemoSecret | undefined {
  const seen = demoState.secrets.filter(
    (secret) => secret.name === name && secret !== without,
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

export const demoSecretPresent = (name: string, projectId: string): boolean =>
  resolve(name, projectId) !== undefined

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

/** `lost`: only those nothing else would serve once it is gone. */
export const demoSecretUses = (
  secret: DemoSecret,
  lost = false,
): Array<CredentialUse> =>
  accountsInUse()
    .filter(
      (use) =>
        resolve(use.name, use.projectId) === secret &&
        !(lost && resolve(use.name, use.projectId, secret)),
    )
    .map((use) => ({
      purpose: use.purpose,
      project_id: use.projectId,
      project_name: projectName(use.projectId),
    }))

export const demoKeyUses = (keyId: string): Array<CredentialUse> =>
  [...demoState.appStoreConnections]
    .filter(([, saved]) => saved.key_id === keyId)
    .map(([projectId]) => ({
      purpose: 'app_store',
      project_id: projectId,
      project_name: projectName(projectId),
    }))

const pipelineName = (id: string | null | undefined) =>
  demoState.pipelines.find((pipeline) => pipeline.id === id)?.name

const secretId = (secret: SecretSummary): string =>
  [secret.scope, secret.pipeline_id ?? secret.project_id, secret.name]
    .filter(Boolean)
    .join(':')

/** Everything an app can use, or with no app what the organization shares. */
export function demoCredentials(
  projectId: string | undefined,
  identities: ReadonlyArray<SigningIdentity>,
): Array<Credential> {
  const here = (use: CredentialUse) =>
    projectId === undefined || use.project_id === projectId
  const visible = demoState.secrets.filter(
    (secret) => secret.scope === 'instance' || secret.project_id === projectId,
  )
  return [
    ...visible
      .map((secret): Credential => ({
        id: secretId(secret),
        kind: secret.email ? 'google_service_account' : 'secret',
        scope: secret.scope,
        name: secret.name,
        project_id: secret.project_id,
        pipeline_id: secret.pipeline_id,
        pipeline_name: pipelineName(secret.pipeline_id),
        detail: secret.email,
        overridden:
          secret.scope === 'instance' &&
          visible.some(
            (other) => other.scope === 'project' && other.name === secret.name,
          ),
        used_by: demoSecretUses(secret).filter(here),
        created_at: secret.created_at,
        updated_at: secret.updated_at,
      }))
      .toSorted((a, b) => a.name.localeCompare(b.name)),
    ...demoState.appStoreConnectKeys
      .filter((key) => !key.project_id || key.project_id === projectId)
      .map((key): Credential => ({
        id: key.id,
        kind: 'app_store_connect_key',
        scope: key.project_id ? 'project' : 'instance',
        name: key.name,
        project_id: key.project_id,
        detail: key.key_id,
        issuer_id: key.issuer_id,
        used_by: demoKeyUses(key.id).filter(here),
        created_at: key.created_at,
        updated_at: key.updated_at,
      })),
    ...identities.map((identity): Credential => ({
      id: identity.id,
      kind: identity.kind,
      scope: 'project',
      name: identity.name,
      project_id: identity.project_id,
      detail: identity.key_alias ?? identity.team_id,
      expires_at: identity.expires_at,
      created_at: identity.created_at,
      updated_at: identity.updated_at,
    })),
  ]
}
