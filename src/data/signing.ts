// An app's signing library: the certificates and keystores its pipelines
// sign with.
import type { SigningIdentity, SigningIdentityKind } from '@oore/client/models'
import { signingExpiries } from './signing-expiry'

const DAY = 86_400

export const SIGNING_KINDS: Array<{ id: SigningIdentityKind; title: string }> =
  [
    { id: 'ios_distribution', title: 'iOS certificate' },
    { id: 'android_keystore', title: 'Android keystore' },
  ]

export interface IdentityLine {
  text: string
  /** Something in it has expired or will within a week. */
  bad: boolean
}

/** One identity in a line: what it is, and the date that comes first. */
export function identityLine(
  identity: SigningIdentity,
  nowSeconds: number,
): IdentityLine {
  if (identity.kind === 'android_keystore') {
    return {
      text: identity.key_alias
        ? `Android keystore · alias ${identity.key_alias}`
        : 'Android keystore',
      bad: false,
    }
  }
  const profiles = identity.profiles?.length ?? 0
  const parts = [
    identity.export_method === 'ad_hoc'
      ? 'iOS certificate · ad hoc'
      : 'iOS certificate',
    ...(profiles > 0
      ? [profiles === 1 ? '1 profile' : `${profiles} profiles`]
      : []),
  ]
  const soonest = signingExpiries([identity], nowSeconds)[0]
  if (!soonest) return { text: parts.join(' · '), bad: false }
  const what = soonest.what.startsWith('Profile') ? 'a profile' : 'certificate'
  const left = Math.ceil((soonest.expiresAt - nowSeconds) / DAY)
  parts.push(
    soonest.band === 'expired'
      ? `${what} expired`
      : `${what} expires in ${left === 1 ? '1 day' : `${left} days`}`,
  )
  return { text: parts.join(' · '), bad: soonest.band !== 'month' }
}

/** The pipelines that sign with it, by name. */
export function usedBy(identity: SigningIdentity): Array<string> {
  const names = [
    ...(identity.used_by_pipelines ?? []),
    ...(identity.used_by ?? []),
  ].map((use) => use.pipeline_name)
  return [...new Set(names)]
}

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
