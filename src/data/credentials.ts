// What an app or the whole organization has stored: secrets, Google service
// accounts, App Store keys and signing files, who uses each, and what is lost
// with one.
import type {
  Credential,
  CredentialMention,
  CredentialUse,
} from '@oore/client/models'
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

export const isSigning = (credential: Pick<Credential, 'kind'>): boolean =>
  credential.kind === 'android_keystore' ||
  credential.kind === 'ios_distribution'

/** Signing files a pipeline holds from before apps kept them in one place. */
export const isLeftBehind = (credential: Credential): boolean =>
  isSigning(credential) && Boolean(credential.pipeline_id)

/** An account Oore signs in to a store with. */
export const isAccount = (credential: Pick<Credential, 'kind'>): boolean =>
  isGoogle(credential) || isAppleKey(credential)

const PURPOSES = {
  app_store: 'App Store',
  firebase: 'Firebase',
  google_play: 'Google Play',
  signing: 'Signing',
}

export const KINDS = {
  android_keystore: 'Android keystore',
  app_store_connect_key: 'App Store Connect',
  google_service_account: 'Google',
  ios_distribution: 'iOS certificate',
  secret: 'Secret',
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

/** What an app uses it for: "Used by Google Play and Firebase". */
export function usesLine(uses: ReadonlyArray<CredentialUse>): string {
  return uses.length === 0 ? '' : `Used by ${listed(uses.map(useName))}`
}

export interface AppUsing {
  app: { id: string; name: string }
  /** "Google Play", "Firebase" or a pipeline's name. */
  what: Array<string>
}

/** The apps that use it, each once, with what for. */
export function appsUsing(uses: ReadonlyArray<CredentialUse>): Array<AppUsing> {
  const apps = new Map<string, AppUsing>()
  for (const use of uses) {
    const one = apps.get(use.project_id) ?? {
      app: { id: use.project_id, name: use.project_name },
      what: [],
    }
    one.what.push(useName(use))
    apps.set(use.project_id, one)
  }
  return [...apps.values()]
}

/** "Google · oore-publisher@acme.iam.gserviceaccount.com · Used by Firebase". */
export function credentialLine(
  credential: Credential,
  /** Over all apps their logos say who uses it. */
  inApp: boolean,
): string {
  return joinMeta(
    !isSecret(credential) && KINDS[credential.kind],
    credential.detail && credential.kind === 'android_keystore'
      ? `alias ${credential.detail}`
      : credential.detail,
    credential.pipeline_name &&
      (isLeftBehind(credential)
        ? `Kept by ${credential.pipeline_name}`
        : `Only in ${credential.pipeline_name}`),
    credential.overridden
      ? "The app's own is used"
      : inApp && usesLine(credential.used_by ?? []),
  )
}

/**
 * The secret of the same name that is read once this one is gone: the app's
 * for a pipeline's, else the organization's.
 */
export function standIn(
  credential: Credential,
  known: ReadonlyArray<Credential>,
): Credential | undefined {
  if (isAppleKey(credential) || isSigning(credential) || isShared(credential))
    return undefined
  const wider = known.filter(
    (other) =>
      other.id !== credential.id &&
      other.name === credential.name &&
      !isAppleKey(other) &&
      !isSigning(other) &&
      !other.pipeline_id,
  )
  const own = wider.find((other) => !isShared(other))
  return (credential.pipeline_id ? own : undefined) ?? wider.find(isShared)
}

/** What keeps it from being deleted: a wider secret can stand in for it. */
export const holding = (
  credential: Credential,
  known: ReadonlyArray<Credential>,
): Array<CredentialUse> =>
  standIn(credential, known) ? [] : (credential.used_by ?? [])

interface Question {
  title: string
  consequence: string
  verb: string
}

/** "Google Play and Firebase of Shop", or the apps where there are more. */
const stopped = (apps: ReadonlyArray<AppUsing>): string =>
  apps.length === 1
    ? `${listed(apps[0].what)} of ${apps[0].app.name}`
    : listed(apps.map((each) => each.app.name))

/** Before it is taken from one app, or from every app that uses it. */
export function removalOf(
  credential: Credential,
  from: ReadonlyArray<AppUsing>,
): Question {
  const one = from.length === 1
  const consequence = one
    ? `This stops working until you pick another: ${stopped(from)}.`
    : `These lose it until you pick another: ${stopped(from)}.`
  return {
    title: one
      ? `Remove ${credential.name} from ${from[0].app.name}?`
      : `Remove ${credential.name} from ${from.length} apps?`,
    consequence: `${consequence} The key itself stays in Oore.`,
    verb: one ? 'Remove' : 'Remove from all',
  }
}

/** Asking to delete one in use offers to take it from its apps first. */
export function blockedDeletion(
  credential: Credential,
  apps: ReadonlyArray<AppUsing>,
): Question {
  const one = apps.length === 1
  return {
    title: `${credential.name} is in use`,
    consequence: `Remove it from ${stopped(apps)} first. What uses it stops working until you pick another. Then you can delete it.`,
    verb: one ? `Remove from ${apps[0].app.name}` : 'Remove from all',
  }
}

/** ".oore.yaml of Shop and .oore.release.yaml of Coin". */
const filesLine = (files: ReadonlyArray<CredentialMention>): string =>
  listed(files.map((file) => `${file.path} of ${file.project_name}`))

export function deletionOf(
  credential: Credential,
  known: ReadonlyArray<Credential>,
): Question {
  const next = standIn(credential, known)
  const files = filesLine(credential.named_in ?? [])
  const consequence = next
    ? isShared(next)
      ? 'The shared secret of the same name takes over.'
      : "The app's secret of the same name takes over."
    : files
      ? `Builds fail while a workflow file names it: ${files}.`
      : isSecret(credential)
        ? 'Builds that read it fail until it is added again.'
        : 'Nothing uses it. Oore cannot bring it back.'
  return { title: `Delete ${credential.name}?`, consequence, verb: 'Delete' }
}

/**
 * Workflow files that stop finding it once it has another name, or belongs to
 * one app only. Oore cannot change them.
 */
export function changeWarning(
  credential: Credential,
  name: string,
  who: string,
): Question | undefined {
  const files = credential.named_in ?? []
  const lost =
    name === credential.name
      ? files.filter((file) => who !== EVERYONE && file.project_id !== who)
      : files
  return lost.length > 0
    ? {
        title: `Change ${credential.name}?`,
        consequence: `Builds fail until you change it in these files too: ${filesLine(lost)}.`,
        verb: 'Change',
      }
    : undefined
}

/** What apps keep for themselves, under each app, where `words` are found. */
export function byApp(
  known: ReadonlyArray<Credential>,
  words: string,
): Array<{ app: { id: string; name: string }; keys: Array<Credential> }> {
  const needle = words.trim().toLowerCase()
  const apps = new Map<
    string,
    { app: { id: string; name: string }; keys: Array<Credential> }
  >()
  for (const each of known) {
    const id = each.project_id
    if (!id) continue
    const name = each.project_name ?? id
    const text = [each.name, name, each.detail, KINDS[each.kind]]
    if (!text.join(' ').toLowerCase().includes(needle)) continue
    const one = apps.get(id) ?? { app: { id, name }, keys: [] }
    one.keys.push(each)
    apps.set(id, one)
  }
  return [...apps.values()].toSorted((a, b) =>
    a.app.name.localeCompare(b.app.name),
  )
}

export const EVERYONE = 'everyone'

/** The choice that adds a key or an account instead of taking one. */
export const NEW = 'new'

interface Choice {
  id: string
  title: string
}

const shared = (credential: Credential) => isShared(credential) && 'Shared'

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
  { id: EVERYONE, title: 'Every app' },
]
