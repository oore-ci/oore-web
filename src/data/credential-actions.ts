// The credentials of an app or of the organization: listed, added, changed,
// taken from the apps that use them, and deleted.
import type { Credential } from '@oore/client/models'
import {
  createAppStoreConnectKey,
  deleteCredential,
  detachCredential,
  updateAppStoreConnectKey,
  updateCredential,
  updateSigningIdentity,
} from '@oore/client/operations'
import {
  listInstanceCredentialsOptions,
  listProjectCredentialsOptions,
} from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { answer, unanswered } from './answer'
import { optional } from './cache'
import { client } from './client'
import { kept, type CredentialEdit } from './credential-edit'
import {
  EVERYONE,
  isAppleKey,
  isShared,
  isSigning,
  scopeOf,
  type SecretScope,
} from './credentials'
import { base64 } from './files'
import { STORE_TAGS } from './live-events'
import { mutateAction, mutateRemoval } from './refresh'
import { addSecret, replaceSecret } from './secret-actions'
import type { KeyEdit } from './store-keys'

const STALE = [
  'Secrets',
  'Store Credentials',
  ...STORE_TAGS,
  'Pipelines',
  'Projects',
  'Pipeline Signing',
]

/** What an app can use, or with no app everything that is stored. */
export function useCredentials(projectId: () => string | undefined) {
  const listed = useQuery(() => {
    const project_id = projectId()
    return project_id === undefined
      ? optional(
          listInstanceCredentialsOptions({
            client: client(),
            query: { apps: true },
          }),
        )
      : optional(
          listProjectCredentialsOptions({
            client: client(),
            path: { project_id },
          }),
        )
  })
  return {
    all: () => answer(listed)?.credentials ?? [],
    /** It has answered, so an empty list is empty. */
    came: () => Boolean(answer(listed)),
    /** Set when it did not load. */
    askAgain: () =>
      unanswered(listed) ? () => void listed.refetch() : undefined,
  }
}

export type Known = ReturnType<typeof useCredentials>

/** Gives back the ID a connection picks it by. */
async function addAccount(sent: {
  edit: KeyEdit
  scope: SecretScope
}): Promise<string> {
  const { edit, scope } = sent
  const file = edit.files.at(0)
  const name = edit.name.trim()
  if (edit.store === 'google_play') {
    const value = (await file?.text()) ?? ''
    return (await addSecret({ scope, name, value })).secret.id
  }
  const made = await createAppStoreConnectKey({
    client: client(),
    body: {
      name,
      key_id: edit.keyId.trim(),
      issuer_id: edit.issuerId.trim(),
      private_key_base64: file ? await base64(file) : '',
      project_id:
        scope !== 'instance' && 'projectId' in scope
          ? scope.projectId
          : undefined,
    },
  })
  return made.key.id
}

async function changeSigning(
  credential: Credential,
  edit: CredentialEdit,
  stored: ReadonlyArray<string>,
): Promise<void> {
  const file = edit.files.at(0)
  const name = edit.name.trim()
  const password = edit.password || undefined
  await updateSigningIdentity({
    client: client(),
    path: {
      project_id: credential.project_id ?? '',
      identity_id: credential.id,
    },
    body:
      credential.kind === 'android_keystore'
        ? {
            name,
            android: {
              keystore_base64: file && (await base64(file)),
              keystore_filename: file?.name,
              store_password: password,
              key_alias: edit.keyAlias.trim() || undefined,
              // Like when it is added: one password for both, unless told.
              key_password: edit.keyPassword || password,
            },
          }
        : {
            name,
            ios: {
              p12_base64: file && (await base64(file)),
              p12_filename: file?.name,
              p12_password: file ? edit.password : password,
              profiles: await Promise.all(
                edit.profiles.map(async (profile) => ({
                  profile_base64: await base64(profile),
                  profile_filename: profile.name,
                })),
              ),
              keep_bundle_ids: kept(stored, edit),
            },
          },
  })
}

/** Its name and who can use it first: its value is stored under the name. */
async function changeCredential(sent: {
  credential: Credential
  edit: CredentialEdit
  /** The bundle IDs it has a profile for. */
  stored: ReadonlyArray<string>
}): Promise<void> {
  const { credential, edit, stored } = sent
  if (isSigning(credential)) return changeSigning(credential, edit, stored)
  const name = edit.name.trim()
  const now = isShared(credential) ? EVERYONE : credential.project_id
  const moved = !credential.pipeline_id && edit.who !== now
  if (name !== credential.name || moved) {
    await updateCredential({
      client: client(),
      path: { id: credential.id },
      body: {
        name,
        shared: moved && edit.who === EVERYONE ? true : undefined,
        project_id: moved && edit.who !== EVERYONE ? edit.who : undefined,
      },
    })
  }
  const file = edit.files.at(0)
  if (isAppleKey(credential)) {
    await updateAppStoreConnectKey({
      client: client(),
      path: { id: credential.id },
      body: {
        key_id: edit.keyId.trim(),
        issuer_id: edit.issuerId.trim(),
        private_key_base64: file ? await base64(file) : undefined,
      },
    })
    return
  }
  const value = file ? await file.text() : edit.value
  if (value === '') return
  const scope = moved
    ? edit.who === EVERYONE
      ? 'instance'
      : { projectId: edit.who }
    : scopeOf(credential)
  await replaceSecret({ scope, name, value })
}

export function useCredentialActions() {
  return {
    /** Adds a store account. */
    save: mutateAction(addAccount, ...STALE),
    change: mutateAction(changeCredential, ...STALE),
    /** Takes it from one app, or from all, and keeps it stored. */
    detach: mutateAction(
      (sent: { id: string; projectId?: string }) =>
        detachCredential({
          client: client(),
          path: { id: sent.id },
          body: { project_id: sent.projectId },
        }),
      ...STALE,
    ),
    /** Takes it from its app, which was its last use, and deletes it. */
    detachLast: mutateRemoval(
      (id: string) =>
        detachCredential({
          client: client(),
          path: { id },
          body: { delete_unused: true },
        }),
      ...STALE,
    ),
    remove: mutateRemoval(
      (id: string) => deleteCredential({ client: client(), path: { id } }),
      ...STALE,
    ),
  }
}
