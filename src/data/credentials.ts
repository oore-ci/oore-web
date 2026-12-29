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

/** "publisher@acme": what tells two service accounts apart. */
export const accountName = (
  email: string | null | undefined,
): string | undefined =>
  email?.replace(/\.iam\.gserviceaccount\.com$/, '') || undefined

/**
 * What a question calls a key: a Google account by its email, as the name of
 * the secret it is kept under means nothing outside a workflow file.
 */
export const called = (
  credential: Pick<Credential, 'detail' | 'kind' | 'name'>,
): string =>
  (isGoogle(credential) && accountName(credential.detail)) || credential.name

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
export function listed(names: ReadonlyArray<string>): string {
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

/** What a row is titled: a Google account by what it is for. */
export function rowTitle(credential: Credential): string {
  if (!isGoogle(credential)) return credential.name
  const uses = credential.used_by ?? []
  if (uses.length === 0) return 'Google account'
  return uses.every((use) => use.purpose === 'firebase')
    ? PURPOSES.firebase
    : PURPOSES.google_play
}

/** "oore-publisher@acme.iam.gserviceaccount.com · Used by Firebase". */
export function credentialLine(
  credential: Credential,
  /** Over all apps their logos say who uses it. */
  inApp: boolean,
): string {
  return joinMeta(
    !isSecret(credential) && !isGoogle(credential) && KINDS[credential.kind],
    credential.detail && credential.kind === 'android_keystore'
      ? `alias ${credential.detail}`
      : (credential.detail ?? (isGoogle(credential) && credential.name)),
    credential.pipeline_name &&
      (isLeftBehind(credential)
        ? `Kept by ${credential.pipeline_name}`
        : `Only in ${credential.pipeline_name}`),
    inApp && usesLine(credential.used_by ?? []),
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

/**
 * What keeps it from being deleted. A wider secret of its name can stand in
 * for it in a pipeline, which asks by name; a connection has picked this one.
 */
export function holding(
  credential: Credential,
  known: ReadonlyArray<Credential>,
): Array<CredentialUse> {
  const uses = credential.used_by ?? []
  return standIn(credential, known)
    ? uses.filter((use) => !use.pipeline_id)
    : uses
}

/**
 * An app's own account that nothing else uses goes with what it was for:
 * left behind, it would only be one more name to wonder about.
 */
export const goesWith = (
  credential: Credential,
  removed: ReadonlyArray<CredentialUse>,
): boolean =>
  isAccount(credential) &&
  !isShared(credential) &&
  !credential.pipeline_id &&
  (credential.named_in ?? []).length === 0 &&
  (credential.used_by ?? []).length <= removed.length

/** Before an app is disconnected from a store: who stops publishing. */
export function disconnection(
  store: string,
  /** The pipelines known to publish with it. */
  pipelines: ReadonlyArray<string>,
  key: Credential | undefined,
  purpose: CredentialUse['purpose'],
): Question {
  const who =
    pipelines.length === 0
      ? "This app's builds stop"
      : `${listed(pipelines)} ${pipelines.length === 1 ? 'stops' : 'stop'}`
  return {
    title: `Disconnect ${store}?`,
    consequence: `${who} publishing to ${store}.${keyGoes(key, purpose)}`,
    verb: 'Disconnect',
  }
}

/** "Release and Beta do not upload to Google Play". */
export const uploadsOff = (pipelines: ReadonlyArray<string>): string =>
  `${listed(pipelines)} ${
    pipelines.length === 1 ? 'does' : 'do'
  } not upload to Google Play`

const only = (key: Credential, purpose: CredentialUse['purpose']) =>
  (key.used_by ?? []).filter((use) => use.purpose === purpose)

/** Whether an app's own key is deleted when the app stops using it for that. */
export const lastUse = (
  key: Credential,
  purpose: CredentialUse['purpose'],
): boolean => goesWith(key, only(key, purpose))

/** " Its key PLAY is deleted too.", when it is. */
export const keyGoes = (
  key: Credential | undefined,
  purpose: CredentialUse['purpose'],
): string =>
  key && lastUse(key, purpose) ? ` Its key ${called(key)} is deleted too.` : ''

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
      ? `Remove ${called(credential)} from ${from[0].app.name}?`
      : `Remove ${called(credential)} from ${from.length} apps?`,
    consequence: `${consequence} ${
      goesWith(credential, credential.used_by ?? [])
        ? 'Nothing else uses the key, so it is deleted too.'
        : 'The key itself stays in Oore.'
    }`,
    verb: one ? 'Remove' : 'Remove from all',
  }
}

/** Asking to delete one in use offers to take it from its apps first. */
export function blockedDeletion(
  credential: Credential,
  apps: ReadonlyArray<AppUsing>,
): Question {
  const one = apps.length === 1
  if (goesWith(credential, credential.used_by ?? [])) {
    return {
      title: `${called(credential)} is in use`,
      consequence: `This stops working until you pick another: ${stopped(apps)}.`,
      verb: 'Remove and delete',
    }
  }
  return {
    title: `${called(credential)} is in use`,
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
  return { title: `Delete ${called(credential)}?`, consequence, verb: 'Delete' }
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

/** What it is, in a column: a Google account by the store it is for. */
export const kindName = (credential: Credential): string =>
  isGoogle(credential) ? rowTitle(credential) : KINDS[credential.kind]

/** "All apps", "Shop", or "Release of Shop" for what one pipeline keeps. */
export function availableTo(credential: Credential): string {
  if (isShared(credential)) return 'All apps'
  const app = credential.project_name ?? 'App'
  return credential.pipeline_name
    ? `${credential.pipeline_name} of ${app}`
    : app
}

/** The apps that use it or name it in a workflow file, each once. */
export function usersOf(
  credential: Pick<Credential, 'named_in' | 'used_by'>,
): Array<{ id: string; name: string }> {
  const apps = new Map(
    [...(credential.used_by ?? []), ...(credential.named_in ?? [])].map(
      (use) => [use.project_id, { id: use.project_id, name: use.project_name }],
    ),
  )
  return [...apps.values()]
}

export const EVERYONE = 'everyone'

/** The choice that adds a key or an account instead of taking one. */
export const NEW = 'new'

interface Choice {
  id: string
  title: string
  /** Named as Google Play's usually is. */
  usual?: boolean
}

const shared = (credential: Credential) => isShared(credential) && 'Shared'

/** The Google accounts an app can use, each by the ID it is stored under. */
export function googleChoices(
  known: ReadonlyArray<Credential>,
  now?: { id: string | undefined; name: string },
): Array<Choice> {
  const accounts = ownFirst(known).filter(
    (each) => isGoogle(each) && !each.pipeline_id,
  )
  /** One account stored under two names is told apart by them. */
  const twice = (one: Credential) =>
    accounts.some(
      (each) =>
        each.id !== one.id &&
        each.scope === one.scope &&
        called(each) === called(one),
    )
  const choices: Array<Choice> = accounts.map((each) => ({
    id: each.id,
    title: joinMeta(called(each), twice(each) && each.name, shared(each)),
    usual: each.name.startsWith(PLAY_SECRET),
  }))
  // One in use that could not be told apart still shows its name.
  if (now?.id && !choices.some((each) => each.id === now.id)) {
    choices.unshift({ id: now.id, title: now.name })
  }
  return [...choices, { id: NEW, title: 'A new .json file' }]
}

/** The shared account an app could use in place of its own. */
export function sharedInstead(
  known: ReadonlyArray<Credential>,
  now: string | undefined,
): Credential | undefined {
  const used = known.find((each) => each.id === now)
  if (!used || isShared(used)) return undefined
  const all = known.filter((each) => isGoogle(each) && isShared(each))
  return (
    all.find((each) => each.name === used.name) ??
    (all.length === 1 ? all[0] : undefined)
  )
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
  (choices.find((each) => each.usual) ?? choices[0]).id

export const WHO = [
  { id: 'app', title: 'This app' },
  { id: EVERYONE, title: 'All apps' },
]
