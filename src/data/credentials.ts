// What an app or the whole organization has stored: secrets, Google service
// accounts, App Store keys and signing files, who uses each, and what is lost
// with one.
import type {
  Credential,
  CredentialUse,
  SigningIdentity,
} from '@oore/client/models'
import { usedBy } from './signing'
import { joinMeta } from './words'

/** An app's own come before what the organization shares with it. */
export const ownFirst = (known: ReadonlyArray<Credential>): Array<Credential> =>
  known.toSorted((a, b) => Number(isShared(a)) - Number(isShared(b)))

/** What the secret with a Google service account is called, unless renamed. */
export const PLAY_SECRET = 'PLAY_SERVICE_ACCOUNT'

/** Where a credential is stored, which is also who can use it. */
export type SecretScope =
  | 'instance'
  | { projectId: string }
  | { pipelineId: string }

export const isShared = (credential: Pick<Credential, 'scope'>): boolean =>
  credential.scope === 'instance'

export function scopeOf(
  credential: Pick<Credential, 'project_id' | 'pipeline_id'>,
): SecretScope {
  if (credential.pipeline_id) return { pipelineId: credential.pipeline_id }
  return credential.project_id
    ? { projectId: credential.project_id }
    : 'instance'
}

export const isSecret = (credential: Pick<Credential, 'kind'>): boolean =>
  credential.kind === 'secret'

export const isGoogle = (credential: Pick<Credential, 'kind'>): boolean =>
  credential.kind === 'google_service_account'

export const isAppleKey = (credential: Pick<Credential, 'kind'>): boolean =>
  credential.kind === 'app_store_connect_key'

/** An account Oore signs in to a store with. */
export const isAccount = (credential: Pick<Credential, 'kind'>): boolean =>
  isGoogle(credential) || isAppleKey(credential)

const PURPOSES = {
  app_store: 'App Store',
  firebase: 'Firebase',
  google_play: 'Google Play',
  signing: 'Signing',
}

const FEW = 3

/** "Rider, Shop, Coin and 2 more". */
function listed(names: ReadonlyArray<string>): string {
  const once = [...new Set(names)]
  const shown = once.slice(0, FEW)
  const rest = once.length - shown.length
  if (rest > 0) return `${shown.join(', ')} and ${rest} more`
  return shown.length < 2
    ? shown.join('')
    : `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}`
}

/** "Google Play", or the pipeline that picks it in its own settings. */
const useName = (use: CredentialUse): string =>
  use.pipeline_name ?? PURPOSES[use.purpose]

/** What uses it, from inside one app or over all of them. */
export function usesLine(
  uses: ReadonlyArray<CredentialUse>,
  inApp: boolean,
): string {
  if (uses.length === 0) return ''
  return `Used by ${listed(
    uses.map((use) => (inApp ? useName(use) : use.project_name)),
  )}`
}

/** "oore-publisher@acme.iam.gserviceaccount.com · Used by Google Play". */
export function accountLine(credential: Credential, inApp: boolean): string {
  return joinMeta(
    isAppleKey(credential) ? 'App Store Connect' : 'Google',
    credential.detail,
    credential.overridden
      ? "The app's own is used"
      : usesLine(credential.used_by ?? [], inApp),
  )
}

export function secretLine(credential: Credential): string {
  return credential.overridden
    ? "The app's own is used"
    : credential.pipeline_name
      ? `Only in ${credential.pipeline_name}`
      : ''
}

/**
 * The secret of the same name that is read once this one is gone: the app's
 * for a pipeline's, else the organization's.
 */
export function standIn(
  credential: Credential,
  known: ReadonlyArray<Credential>,
): Credential | undefined {
  if (isAppleKey(credential) || isShared(credential)) return undefined
  const wider = known.filter(
    (other) =>
      other.id !== credential.id &&
      other.name === credential.name &&
      !isAppleKey(other) &&
      !other.pipeline_id,
  )
  const own = wider.find((other) => !isShared(other))
  return (credential.pipeline_id ? own : undefined) ?? wider.find(isShared)
}

export interface Deletion {
  consequence: string
  /** Something stops working, and the question has said what. */
  force: boolean
}

/** What is lost with a credential, for the question before it goes. */
export function deletionOf(
  credential: Credential,
  known: ReadonlyArray<Credential>,
  inApp: boolean,
): Deletion {
  const next = standIn(credential, known)
  if (next) {
    return {
      consequence: isShared(next)
        ? "The organization's secret of the same name takes over."
        : "The app's secret of the same name takes over.",
      force: false,
    }
  }
  const uses = credential.used_by ?? []
  if (uses.length > 0) {
    const names = uses.map((use) =>
      inApp ? useName(use) : `${useName(use)} of ${use.project_name}`,
    )
    return {
      consequence: `It is in use. Until you pick another, this stops working: ${listed(names)}.`,
      force: true,
    }
  }
  return {
    consequence: isAppleKey(credential)
      ? 'No app or pipeline uses it.'
      : 'Builds that read it fail until it is added again.',
    force: false,
  }
}

/** The same for signing files, which pipelines pick by name. */
export function signingDeletion(identity: SigningIdentity): Deletion {
  const users = usedBy(identity)
  return users.length > 0
    ? {
        consequence: `Until you pick another, these cannot sign: ${listed(users)}.`,
        force: true,
      }
    : {
        consequence: 'Its certificate or keystore is removed from Oore.',
        force: false,
      }
}

/** The choice that adds a key or an account instead of taking one. */
export const NEW = 'new'

interface Choice {
  id: string
  title: string
}

const shared = (credential: Credential) =>
  isShared(credential) && 'Organization'

/** The Google accounts an app can use, by the secret that holds each. */
export function googleChoices(
  known: ReadonlyArray<Credential>,
  now: string | undefined,
): Array<Choice> {
  const choices = ownFirst(known)
    .filter((each) => isGoogle(each) && !each.overridden && !each.pipeline_id)
    .map((each) => ({
      id: each.name,
      title: joinMeta(each.name, each.detail?.split('@')[0], shared(each)),
    }))
  // One in use that could not be told apart still shows its name.
  if (now && !choices.some((each) => each.id === now)) {
    choices.unshift({ id: now, title: now })
  }
  return [...choices, { id: NEW, title: 'A new .json file' }]
}

/** The App Store keys an app can use. */
export function appleChoices(known: ReadonlyArray<Credential>): Array<Choice> {
  return [
    ...ownFirst(known.filter(isAppleKey)).map((each) => ({
      id: each.id,
      title: joinMeta(each.name, each.detail, shared(each)),
    })),
    { id: NEW, title: 'A new key' },
  ]
}

/** The one to start from: named as Google Play's usually is, else the first. */
export const likely = (choices: ReadonlyArray<Choice>): string =>
  (choices.find((each) => each.id.startsWith(PLAY_SECRET)) ?? choices[0]).id

export const WHO = [
  { id: 'app', title: 'This app' },
  { id: 'everyone', title: 'Every app' },
]
