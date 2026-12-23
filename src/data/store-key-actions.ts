// Adding, changing and deleting the shared store keys.
import {
  createAppStoreConnectKey,
  createInstanceSecret,
  deleteAppStoreConnectKey,
  deleteInstanceSecret,
  rotateInstanceSecret,
  updateAppStoreConnectKey,
} from '@oore/client/operations'
import { client } from './client'
import { base64 } from './files'
import { mutateAction } from './refresh'
import { PLAY_SECRET, type KeyEdit } from './store-keys'

const STALE = ['Store Credentials', 'Secrets', 'Pipelines']

export function useStoreKeyActions() {
  const save = mutateAction(
    async (sent: { edit: KeyEdit; playStored: boolean }) => {
      const { edit } = sent
      const file = edit.files.at(0)
      if (edit.store === 'google_play') {
        const value = (await file?.text()) ?? ''
        return sent.playStored
          ? rotateInstanceSecret({
              client: client(),
              path: { name: PLAY_SECRET },
              body: { value },
            })
          : createInstanceSecret({
              client: client(),
              body: { name: PLAY_SECRET, value },
            })
      }
      const named = {
        name: edit.name.trim(),
        key_id: edit.keyId.trim(),
        issuer_id: edit.issuerId.trim(),
      }
      if (edit.id) {
        return updateAppStoreConnectKey({
          client: client(),
          path: { id: edit.id },
          body: {
            ...named,
            private_key_base64: file ? await base64(file) : undefined,
          },
        })
      }
      return createAppStoreConnectKey({
        client: client(),
        body: {
          ...named,
          private_key_base64: file ? await base64(file) : '',
        },
      })
    },
    ...STALE,
  )
  /** A key added on the way to connecting an app: gives back its id. */
  const add = mutateAction(
    async (sent: {
      name: string
      keyId: string
      issuerId: string
      file: File
    }) => {
      const made = await createAppStoreConnectKey({
        client: client(),
        body: {
          name: sent.name,
          key_id: sent.keyId,
          issuer_id: sent.issuerId,
          private_key_base64: await base64(sent.file),
        },
      })
      return made.key.id
    },
    ...STALE,
  )
  const remove = mutateAction(
    (id: string) =>
      deleteAppStoreConnectKey({ client: client(), path: { id } }),
    ...STALE,
  )
  /** Google Play's one key is a secret, so it goes the way secrets do. */
  const removePlay = mutateAction<void, unknown>(
    () =>
      deleteInstanceSecret({ client: client(), path: { name: PLAY_SECRET } }),
    ...STALE,
  )
  return { add, remove, removePlay, save }
}
