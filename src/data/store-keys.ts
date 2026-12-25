// The accounts Oore signs in to the stores with: one Google service account
// or App Store key as it is typed.
import type { Credential } from '@oore/client/models'
import { isAppleKey, PLAY_SECRET } from './credentials'
import type { Wrong } from './wrong'

export const STORES = [
  { id: 'app_store', title: 'App Store Connect' },
  { id: 'google_play', title: 'Google' },
]

export interface KeyEdit {
  store: string
  /** The one being changed; absent for a new one. */
  id?: string
  /** Who can use a new one: 'app' or 'everyone'. */
  who: string
  name: string
  keyId: string
  issuerId: string
  /** The .p8 or the service account's .json. */
  files: Array<File>
}

export function newKey(store: string): KeyEdit {
  return { store, who: 'app', name: '', keyId: '', issuerId: '', files: [] }
}

export function editKey(credential: Credential): KeyEdit {
  const apple = isAppleKey(credential)
  return {
    store: apple ? 'app_store' : 'google_play',
    id: credential.id,
    who: 'app',
    name: credential.name,
    keyId: (apple && credential.detail) || '',
    issuerId: credential.issuer_id ?? '',
    files: [],
  }
}

/** The name for one more service account, beside the secrets there are. */
export function freeSecret(
  taken: ReadonlyArray<Pick<Credential, 'name'>>,
): string {
  const names = new Set(taken.map((each) => each.name))
  let name = PLAY_SECRET
  for (let n = 2; names.has(name); n += 1) name = `${PLAY_SECRET}_${n}`
  return name
}

/** What stops a secret from being called that, or nothing. */
export const secretNameError = (name: string): string | undefined =>
  /^[A-Za-z_][A-Za-z0-9_]*$/.test(name)
    ? undefined
    : 'Use letters, digits and _ only'

/** What stops a key from being saved, or nothing. */
export function keyError(
  edit: Pick<KeyEdit, 'store' | 'id' | 'name' | 'keyId' | 'issuerId'>,
  picked: number,
): Wrong<KeyEdit> | undefined {
  if (edit.store === 'google_play') {
    const named = secretNameError(edit.name.trim())
    if (named) return ['name', named]
    return picked === 0 ? ['files', 'Choose the .json file'] : undefined
  }
  if (edit.name.trim() === '') return ['name', 'Name the key']
  if (edit.keyId.trim() === '') return ['keyId', 'Type the key ID']
  if (edit.issuerId.trim() === '') return ['issuerId', 'Type the issuer ID']
  // A stored key keeps its file unless a new one is picked.
  return picked === 0 && !edit.id ? ['files', 'Choose the .p8 file'] : undefined
}
