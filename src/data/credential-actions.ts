// The credentials of an app or of the organization: listed, and the accounts
// Oore signs in to the stores with added, changed and deleted.
import type { Credential } from '@oore/client/models'
import {
  createAppStoreConnectKey,
  deleteAppStoreConnectKey,
  updateAppStoreConnectKey,
} from '@oore/client/operations'
import {
  listInstanceCredentialsOptions,
  listProjectCredentialsOptions,
} from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { answer, unanswered } from './answer'
import { optional } from './cache'
import { client } from './client'
import { isAppleKey, scopeOf, type SecretScope } from './credentials'
import { base64 } from './files'
import { mutateAction } from './refresh'
import { addSecret, deleteSecret, replaceSecret } from './secret-actions'
import type { KeyEdit } from './store-keys'

const STALE = ['Secrets', 'Store Credentials', 'App Stores', 'Pipelines']

/** What an app can use, or with no app what the organization shares. */
export function useCredentials(projectId: () => string | undefined) {
  const listed = useQuery(() => {
    const project_id = projectId()
    return project_id === undefined
      ? optional(listInstanceCredentialsOptions({ client: client() }))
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

/** Gives back what a connection names it by: a key's id, a secret's name. */
async function saveAccount(sent: {
  edit: KeyEdit
  scope: SecretScope
}): Promise<string> {
  const { edit, scope } = sent
  const file = edit.files.at(0)
  const name = edit.name.trim()
  if (edit.store === 'google_play') {
    const secret = { scope, name, value: (await file?.text()) ?? '' }
    await (edit.id === undefined ? addSecret(secret) : replaceSecret(secret))
    return name
  }
  const body = {
    name,
    key_id: edit.keyId.trim(),
    issuer_id: edit.issuerId.trim(),
  }
  if (edit.id !== undefined) {
    await updateAppStoreConnectKey({
      client: client(),
      path: { id: edit.id },
      body: {
        ...body,
        private_key_base64: file ? await base64(file) : undefined,
      },
    })
    return edit.id
  }
  const made = await createAppStoreConnectKey({
    client: client(),
    body: {
      ...body,
      private_key_base64: file ? await base64(file) : '',
      project_id:
        scope !== 'instance' && 'projectId' in scope
          ? scope.projectId
          : undefined,
    },
  })
  return made.key.id
}

export function useCredentialActions() {
  const save = mutateAction(saveAccount, ...STALE)
  const remove = mutateAction(
    async (sent: { credential: Credential; force: boolean }) => {
      const { credential, force } = sent
      if (isAppleKey(credential)) {
        await deleteAppStoreConnectKey({
          client: client(),
          path: { id: credential.id },
          query: { force },
        })
      } else {
        await deleteSecret(scopeOf(credential), credential.name, force)
      }
    },
    ...STALE,
  )
  return { remove, save }
}
