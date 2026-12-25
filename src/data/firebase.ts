// The Firebase project an app reports its crashes to.
import type { ProjectFirebaseConnection } from '@oore/client/models'
import { NEW } from './credentials'
import type { KeyEdit } from './store-keys'
import { ago, nowSeconds } from './time'
import type { Wrong } from './wrong'

export interface FirebaseEdit extends Omit<KeyEdit, 'store' | 'id' | 'name'> {
  /** The secret with the service account, or `NEW`. */
  secret: string
  android: string
  ios: string
}

export const appIdOf = (
  connection: ProjectFirebaseConnection | null | undefined,
  platform: 'android' | 'ios',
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

/** "Android, iPhone · read 4m ago", or why it cannot be read. */
export function firebaseLine(
  connection: ProjectFirebaseConnection,
  now = nowSeconds(),
) {
  if (!connection.service_account_secret_present) {
    return {
      text: `The secret ${connection.service_account_secret} is gone`,
      wrong: true,
    }
  }
  const failed = connection.apps.find((app) => app.error)
  if (failed) {
    const phone = PHONES.get(failed.platform) ?? failed.platform
    return { text: `${phone}: ${failed.error}`, wrong: true }
  }
  const reads = connection.apps.flatMap((app) => app.read_at ?? [])
  const read =
    reads.length < connection.apps.length
      ? 'first read soon'
      : `read ${ago(now - Math.min(...reads))}`
  const phones = connection.apps.map(
    (app) => PHONES.get(app.platform) ?? app.platform,
  )
  return { text: `${phones.join(', ')} · ${read}`, wrong: false }
}
