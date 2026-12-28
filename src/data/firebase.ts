// The Firebase project an app reports its crashes to.
import type {
  FirebaseAppChoice,
  ProjectFirebaseApp,
  ProjectFirebaseConnection,
  StoreProblem,
} from '@oore/client/models'
import { accountName, NEW } from './credentials'
import type { KeyEdit } from './store-keys'
import { problemOf, readLine, statusOf } from './store-status'
import { nowSeconds } from './time'
import { joinMeta } from './words'
import type { Wrong } from './wrong'

export type Phone = 'android' | 'ios'

export interface FirebaseEdit extends Omit<KeyEdit, 'store' | 'id' | 'name'> {
  /** The stored service account's ID, or `NEW`. */
  secret: string
  android: string
  ios: string
}

export const appIdOf = (
  connection: ProjectFirebaseConnection | null | undefined,
  platform: Phone,
): string =>
  connection?.apps.find((app) => app.platform === platform)?.app_id ?? ''

/** What stops a connection from being sent, or nothing. */
export function firebaseError(
  edit: Pick<FirebaseEdit, 'secret' | 'files' | 'android' | 'ios'>,
): Wrong<FirebaseEdit> | undefined {
  if (edit.secret === NEW && edit.files.length === 0) {
    return ['files', 'Pick the service account .json']
  }
  const [android, ios] = [edit.android.trim(), edit.ios.trim()]
  if (!android && !ios) return ['android', 'Add an app ID, or the iOS one']
  if (android && !/^\d+:\d+:android:[\da-f]+$/i.test(android)) {
    return ['android', 'Looks like 1:123456:android:abc123']
  }
  return ios && !/^\d+:\d+:ios:[\da-f]+$/i.test(ios)
    ? ['ios', 'Looks like 1:123456:ios:abc123']
    : undefined
}

const PHONES = new Map([
  ['android', 'Android'],
  ['ios', 'iPhone'],
])

/** "Android", for the `android` app of a connection. */
export const phoneOf = (platform: string): string =>
  PHONES.get(platform) ?? platform

interface Line {
  text: string
  wrong: boolean
}

/** "publisher@acme · Shared · Read 4m ago", with the read that is oldest. */
export function firebaseLine(
  connection: ProjectFirebaseConnection,
  now = nowSeconds(),
): Line {
  if (!connection.service_account_secret_present) {
    return {
      text: `${connection.service_account_secret} was deleted`,
      wrong: true,
    }
  }
  const reads = connection.apps.map(statusOf)
  const oldest = reads.toSorted(
    (a, b) => (a.checked_at ?? 0) - (b.checked_at ?? 0),
  )[0]
  const read = reads.find((each) => each.reading) ?? oldest
  return {
    text: joinMeta(
      accountName(connection.account) ?? connection.service_account_secret,
      connection.shared && 'Shared',
      read && readLine(read, now),
    ),
    wrong: reads.some((each) => each.problem),
  }
}

/** What Firebase refuses, each reason once. */
export interface Refusal {
  title: string
  problem: StoreProblem
  /** It holds for the whole connection, not for one phone. */
  whole: boolean
}

export function refusals(
  apps: ReadonlyArray<ProjectFirebaseApp>,
): Array<Refusal> {
  const found = apps.flatMap((app) => {
    const problem = problemOf(app)
    const title = `Firebase for ${phoneOf(app.platform)}`
    return problem ? [{ title, problem, whole: false }] : []
  })
  const reasons = new Set(
    found.map(({ problem }) => `${problem.message} ${problem.fix_url ?? ''}`),
  )
  return found.length === apps.length && reasons.size === 1
    ? [{ ...found[0], title: 'Firebase', whole: true }]
    : found
}

/** The app IDs to pick from for one phone, and what stays connected. */
export function appChoices(
  apps: ReadonlyArray<FirebaseAppChoice>,
  platform: Phone,
  now: string,
): Array<{ id: string; title: string }> {
  const found = apps
    .filter((app) => app.platform === platform)
    .map((app) => ({
      id: app.app_id,
      title: joinMeta(app.identifier || app.name, app.firebase_project),
    }))
  return [
    ...found,
    ...(now && !found.some((each) => each.id === now)
      ? [{ id: now, title: now }]
      : []),
    { id: '', title: 'None' },
  ]
}

/** The one app that has the package name or bundle ID the store knows. */
export function sameApp(
  apps: ReadonlyArray<FirebaseAppChoice>,
  platform: Phone,
  identifier: string | null | undefined,
): string {
  const same = apps.filter(
    (app) => app.platform === platform && app.identifier === identifier,
  )
  return same.length === 1 ? same[0].app_id : ''
}
