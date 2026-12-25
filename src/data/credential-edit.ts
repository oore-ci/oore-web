// One stored credential as it is changed: every part is what is stored until
// something else is typed or picked.
import type { Credential } from '@oore/client/models'
import {
  EVERYONE,
  isAppleKey,
  isGoogle,
  isSecret,
  isShared,
  isSigning,
} from './credentials'
import { secretNameError } from './store-keys'
import type { Wrong } from './wrong'

export interface CredentialEdit {
  name: string
  /** The app that keeps it, or everyone. */
  who: string
  /** A plain secret's new value. */
  value: string
  keyId: string
  issuerId: string
  /** The new .p8, .json, .p12 or keystore. */
  files: Array<File>
  /** The password of the .p12 or the keystore. */
  password: string
  keyAlias: string
  keyPassword: string
  /** New provisioning profiles, beside the stored ones that stay. */
  profiles: Array<File>
  /** The bundle IDs whose stored profile goes. */
  dropped: Array<string>
}

export function editOf(credential: Credential): CredentialEdit {
  const apple = isAppleKey(credential)
  return {
    name: credential.name,
    who: isShared(credential) ? EVERYONE : (credential.project_id ?? ''),
    value: '',
    keyId: (apple && credential.detail) || '',
    issuerId: credential.issuer_id ?? '',
    files: [],
    password: '',
    keyAlias:
      (credential.kind === 'android_keystore' && credential.detail) || '',
    keyPassword: '',
    profiles: [],
    dropped: [],
  }
}

/** Secrets and accounts of an app or of everyone; a pipeline's stay there. */
export const canMove = (credential: Credential): boolean =>
  !isSigning(credential) && !credential.pipeline_id

/** The stored profiles that stay, of the bundle IDs that have one. */
export const kept = (
  stored: ReadonlyArray<string>,
  edit: CredentialEdit,
): Array<string> => stored.filter((id) => !edit.dropped.includes(id))

/** What stops the change from being saved, or nothing. */
export function editError(
  credential: Credential,
  edit: CredentialEdit,
  stored: ReadonlyArray<string>,
): Wrong<CredentialEdit> | undefined {
  const name = edit.name.trim()
  if (isSecret(credential) || isGoogle(credential)) {
    const wrong = secretNameError(name)
    return wrong ? ['name', wrong] : undefined
  }
  if (name === '') return ['name', 'Name it']
  if (isAppleKey(credential)) {
    if (edit.keyId.trim() === '') return ['keyId', 'Type the key ID']
    if (edit.issuerId.trim() === '') return ['issuerId', 'Type the issuer ID']
    return edit.keyId.trim() !== credential.detail && edit.files.length === 0
      ? ['files', 'Choose the .p8 file of that key']
      : undefined
  }
  if (credential.kind === 'android_keystore') {
    if (edit.files.length > 0 && edit.password === '')
      return ['password', "Type the new keystore's password"]
    return edit.keyAlias.trim() === ''
      ? ['keyAlias', 'Type the key alias']
      : undefined
  }
  return kept(stored, edit).length + edit.profiles.length === 0
    ? ['profiles', 'It needs at least one profile']
    : undefined
}
