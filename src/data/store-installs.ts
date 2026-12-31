// Who has each version installed, as Google Play's monthly reports count it.
// They come days late, so every number says which day it is from.
import type {
  Release,
  StoreAppVitals,
  StoreInstalls,
  StoreVersionInstalls,
  StoreVersionUse,
} from '@oore/client/models'
import type { Stat } from '../kit'
import { versionName } from './health'
import { LANGUAGE } from './time'
import { shareText } from './version-use'

const shortDay = new Intl.DateTimeFormat(LANGUAGE, {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})

/** "Google Play, 27 Dec": whose numbers, and the day they are of. */
export function installsLine({ days }: Pick<StoreInstalls, 'days'>): string {
  const last = days.at(-1)
  return last
    ? `Google Play, ${shortDay.format(Date.parse(last))}`
    : 'Google Play'
}

/** What an app's reports say, where one was read. */
export const installsOf = (app: StoreAppVitals): StoreInstalls | undefined =>
  app.installs && app.installs.days.length > 0 ? app.installs : undefined

/**
 * The same shape as what Crashlytics counts, so one graph draws either. A
 * version Oore never built has only its code for a name.
 */
export function installsAsUse(
  app: StoreAppVitals,
): StoreVersionUse | undefined {
  const installs = installsOf(app)
  return (
    installs && {
      store: app.store,
      days: installs.days,
      versions: installs.versions.map((version) => ({
        version_name:
          version.version_name ??
          versionName({ version_code: version.version_code }),
        build: String(version.version_code),
        shares: version.shares,
      })),
    }
  )
}

/** Who has what: from Crashlytics, else from Google Play's reports. */
export const spreadOf = (
  counted: ReadonlyArray<StoreVersionUse>,
  apps: ReadonlyArray<StoreAppVitals>,
): Array<StoreVersionUse> => {
  const reported = apps
    .filter(
      (app) =>
        !counted.some(
          ({ store, versions }) => store === app.store && versions.length > 0,
        ),
    )
    .flatMap((app) => installsAsUse(app) ?? [])
  return [
    ...counted.filter(
      ({ store }) => !reported.some((other) => other.store === store),
    ),
    ...reported,
  ]
}

/** The version a Google Play release brought, in its app's reports. */
export function installsOfRelease(
  apps: ReadonlyArray<StoreAppVitals>,
  release: Pick<
    Release,
    'store' | 'project_id' | 'package_name' | 'version_code'
  >,
):
  | { app: StoreAppVitals; installs: StoreInstalls; own: StoreVersionInstalls }
  | undefined {
  if (release.store !== 'google_play') return undefined
  for (const app of apps) {
    const installs = installsOf(app)
    if (
      app.project_id !== release.project_id ||
      app.store !== release.store ||
      (release.package_name && app.app_identifier !== release.package_name)
    ) {
      continue
    }
    const own = installs?.versions.find(
      ({ version_code: code }) => code === release.version_code,
    )
    if (installs && own) return { app, installs, own }
  }
  return undefined
}

export const installedStat = (
  installs: StoreInstalls,
  own: StoreVersionInstalls,
): Stat => ({
  title: 'Installed on',
  value: own.devices.toLocaleString('en'),
  note: `Devices, ${installsLine(installs)}`,
})

/** Where nothing but the reports counts the version. */
export function installStats(
  installs: StoreInstalls,
  own: StoreVersionInstalls,
): Array<Stat> {
  const share = own.shares.at(-1)
  return [
    installedStat(installs, own),
    {
      title: 'Share',
      value: share == null ? 'Unknown' : shareText(share),
      note:
        installs.devices == null
          ? undefined
          : `Of ${installs.devices.toLocaleString('en')} devices`,
    },
  ]
}

/** The bucket to save: only one that someone changed, and '' to forget it. */
export function bucketChange(edit: {
  bucket?: string
  savedBucket?: string
}): string | undefined {
  const typed = edit.bucket?.trim()
  return typed === (edit.savedBucket ?? '') ? undefined : typed
}
