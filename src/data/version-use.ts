// Who has a version and how it does for them: Crashlytics counts it for the
// builds people use, TestFlight for the ones testers have.
import type {
  ProjectVersionUseResponse,
  Release,
  ReleaseStore,
  StoreVersionUse,
  VersionUse,
} from '@oore/client/models'
import type { Stat } from '../kit'
import { ago, nowSeconds } from './time'

const PERCENT = 100
export const storeOf = (
  app: Pick<ProjectVersionUseResponse, 'stores'> | undefined,
  store: ReleaseStore,
): StoreVersionUse | undefined =>
  app?.stores.find((each) => each.store === store)

export const buildKey = (
  version: Pick<VersionUse, 'version_name' | 'build'>,
): string => `${version.version_name} (${version.build})`

/**
 * Whether Crashlytics counts this build for the release. On Google Play the
 * code is the build, and the release's name is what someone typed.
 */
export const isBuildOf = (
  version: Pick<VersionUse, 'version_name' | 'build'>,
  release: Pick<Release, 'store' | 'version_code' | 'version_name'>,
): boolean =>
  version.build === String(release.version_code) &&
  (release.store === 'google_play' ||
    version.version_name === release.version_name)

/** The version a release brought, among the ones of its store. */
export function ofRelease(
  app: Pick<ProjectVersionUseResponse, 'stores'> | undefined,
  release: Release,
) {
  const store = storeOf(app, release.store)
  const own = store?.versions.find((each) => isBuildOf(each, release))
  return store && own ? { store, own } : undefined
}

export const devicesText = (count: number): string =>
  `${count.toLocaleString('en')} ${count === 1 ? 'device' : 'devices'}`

export const shareText = (share: number): string =>
  share < 0.01 ? 'Under 1%' : `${Math.round(share * PERCENT)}%`

export const rateText = (rate: number): string => {
  const text = `${(rate * PERCENT).toFixed(2)}%`
  // 99.996% has crashed for someone.
  return rate < 1 && text === '100.00%' ? '99.99%' : text
}

/** Its newest share. A day that has only just begun has none yet. */
export function latestShare({ shares }: Pick<VersionUse, 'shares'>) {
  const today = shares?.at(-1)
  if (today != null) return { share: today, day: 'Today so far' }
  const before = shares?.at(-2)
  return before == null ? undefined : { share: before, day: 'Yesterday' }
}

/** "Crashlytics, read 4m ago". */
export const readLine = (
  { read_at: at }: Pick<StoreVersionUse, 'read_at'>,
  now = nowSeconds(),
): string => (at ? `Crashlytics, read ${ago(now - at)}` : 'Crashlytics')

/** Under this many devices a rate says too little to compare. */
const FEW = 100
/** Two rates this many standard errors apart are not chance, 95 in 100. */
const SURE = 1.96

/** Better or worse than the version before, when it is more than chance. */
export function turned({
  crash_free: rate,
  compared,
  devices,
}: VersionUse): Stat['turn'] {
  if (rate == null || devices == null || !compared) return undefined
  if (Math.min(devices, compared.devices) < FEW) return undefined
  const spread = (of: number, count: number) => (of * (1 - of)) / count
  const more = rate - compared.crash_free
  const chance = Math.sqrt(
    spread(rate, devices) + spread(compared.crash_free, compared.devices),
  )
  if (more === 0 || Math.abs(more) < SURE * chance) {
    return { is: 'none', text: 'Similar' }
  }
  return more > 0 ? { is: 'ok', text: 'Better' } : { is: 'need', text: 'Worse' }
}

/** The three numbers a release people have is read by. */
export function versionStats(own: VersionUse): Array<Stat> {
  const { compared, crash_free: rate, devices } = own
  const latest = latestShare(own)
  return [
    {
      title: 'Active on',
      value: devices == null ? 'Unknown' : devices.toLocaleString('en'),
      note: 'Devices, 7 days',
    },
    {
      title: 'Share',
      value: latest ? shareText(latest.share) : 'Unknown',
      note: latest ? `${latest.day}, of active devices` : 'Test build',
    },
    {
      title: 'Crash-free',
      value: rate == null ? 'Unknown' : rateText(rate),
      turn: turned(own),
      note: compared
        ? `${compared.version_name} had ${rateText(compared.crash_free)}, same days`
        : 'Of devices, 7 days',
    },
  ]
}

const times = (count: number, one: string, many: string) =>
  `${count.toLocaleString('en')} ${count === 1 ? one : many}`

/** What testers did with a TestFlight build. */
export function testerStats(
  usage: NonNullable<Release['testflight_usage']>,
  now = nowSeconds(),
): Array<Stat> {
  return [
    {
      title: 'Installed by',
      value: times(usage.installs, 'tester', 'testers'),
      note: `Of ${usage.invites.toLocaleString('en')} invited`,
    },
    {
      title: 'Opened',
      value: times(usage.sessions, 'time', 'times'),
      note: `TestFlight, read ${ago(now - usage.read_at)}`,
    },
    {
      title: 'Crashes',
      value: usage.crashes.toLocaleString('en'),
      note: times(usage.feedback, 'comment', 'comments'),
    },
  ]
}
