// An app's signing library: the certificates and keystores its pipelines
// sign with.
import type { SigningIdentityKind } from '@oore/client/models'

export const SIGNING_KINDS: Array<{ id: SigningIdentityKind; title: string }> =
  [
    { id: 'ios_distribution', title: 'iOS certificate' },
    { id: 'android_keystore', title: 'Android keystore' },
  ]

export interface IdentityUpload {
  kind: SigningIdentityKind
  name: string
  /** The .p12 or the keystore. */
  file: File | undefined
  /** The .p12 password, or the keystore's. */
  password: string
  profiles: Array<File>
  keyAlias: string
  keyPassword: string
}

export type UploadField = 'file' | 'profiles' | 'name' | 'keyAlias'

/** The first field the sheet still needs, in the order it asks. */
export function stillNeeds(
  upload: IdentityUpload,
): readonly [UploadField, string] | undefined {
  const ios = upload.kind === 'ios_distribution'
  if (!upload.file) {
    return ['file', ios ? 'Choose the .p12 file' : 'Choose the keystore file']
  }
  if (ios && upload.profiles.length === 0) {
    return ['profiles', 'Choose a .mobileprovision file']
  }
  if (!upload.name.trim()) return ['name', 'Name it']
  return ios || upload.keyAlias.trim()
    ? undefined
    : ['keyAlias', 'Type the key alias']
}

/** "upload-keystore", from the file "upload-keystore.jks". */
export function nameOfFile(file: Pick<File, 'name'> | undefined): string {
  return file?.name.replace(/\.[^.]+$/, '') ?? ''
}
