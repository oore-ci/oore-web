// Who has a version and how it does for them, from every source that can say:
// Crashlytics first, the stores days later. Each number keeps who
// said it and how old it is, because no two sources count the same thing.
import type { Release, ReleaseStore } from '@oore/client/models'
import { useQuery } from '@tanstack/solid-query'
import type { ShareLine, Stat } from '../kit'
import { optional } from './cache'
import { session } from './session'
import { ago, dateName, nowSeconds } from './time'

const PERCENT = 100

/** A number, who said it, and the last moment it covers. Crashlytics does
 *  not say how far it goes, so there it is when Oore read it. */
export interface Told {
  value: number
  by: 'Crashlytics' | 'Google Play' | 'Play Console'
  through: number
}

export interface NewIssue {
  id: string
  title: string
  location: string
  devices: number
  /** First seen in this version, or closed once and back in it. */
  signal: 'fresh' | 'regressed'
  url: string
}

export interface KeyEvent {
  name: string
  /** The part of the people on the version who did it, 0 to 1. */
  share: number
  /** The same on the version before it. */
  before: number
}

export interface VersionUse {
  code: number
  name: string
  /** Devices that opened it in the last 7 days. */
  opened?: Told
  /** Devices it is on, opened or not. */
  installed?: Told
  /** Its part of the devices that opened the app, a day at a time. */
  shares: Array<number | null>
  crashFree?: Told
  /** The version before it, over the same days: a shorter time alone makes
   *  the rate better. */
  against?: { name: string; crashFree: number; devices: number }
  /** ANRs, which only Android has. */
  anrs?: Told
  issues: Array<NewIssue>
  events: Array<KeyEvent>
  /** What TestFlight counts of a build. */
  testers?: {
    installs: number
    invited: number
    sessions: number
    crashes: number
  }
}

export interface StoreUse {
  store: ReleaseStore
  /** The day each share is of, in seconds. */
  days: Array<number>
  versions: Array<VersionUse>
}

export interface UseSource {
  id: string
  title: string
  says: string
  through?: number
  /** Why it says nothing, where it does not. */
  wrong?: string
}

export interface AppUse {
  /** Crashlytics and Analytics are connected. */
  firebase: boolean
  stores: Array<StoreUse>
  sources: Array<UseSource>
}

export function useAppUse(projectId: () => string) {
  return useQuery(() => {
    const { instance, token } = session()
    const url = `${instance.baseUrl}/v1/projects/${projectId()}/version-use`
    return optional({
      queryKey: ['version-use', projectId()],
      queryFn: async (): Promise<AppUse> => {
        const response = await fetch(url, {
          headers: { Authorization: `Bearer ${token ?? ''}` },
        })
        if (!response.ok) throw new Error('Version use did not load')
        return response.json()
      },
    })
  })
}

export const useOf = (
  app: AppUse | undefined,
  store: ReleaseStore,
): StoreUse | undefined => app?.stores.find((each) => each.store === store)

/** The version a release brought, and the one most people had before it. */
export function useOfRelease(app: AppUse | undefined, release: Release) {
  const store = useOf(app, release.store)
  const at = store?.versions.findIndex(
    (each) => each.code === release.version_code,
  )
  if (!store || at === undefined || at < 0) return undefined
  const latest = (version: VersionUse) => version.shares.at(-1) ?? 0
  const before = store.versions
    .slice(at + 1)
    .toSorted((a, b) => latest(b) - latest(a))[0]
  return { store, own: store.versions[at], before }
}

const devices = (count: number) =>
  `${count.toLocaleString('en')} ${count === 1 ? 'device' : 'devices'}`

export const shareText = (share: number | null | undefined) =>
  share === null || share === undefined
    ? undefined
    : share < 0.01
      ? 'Under 1%'
      : `${Math.round(share * PERCENT)}%`

export const rateText = (rate: number) => `${(rate * PERCENT).toFixed(2)}%`

/** "Crashlytics, read 4m ago", or "Play Console, to 20 Dec". */
export function toldBy(told: Told, now = nowSeconds()): string {
  const age = now - told.through
  return told.by === 'Crashlytics'
    ? `${told.by}, read ${ago(age)}`
    : `${told.by}, to ${dateName(told.through)}`
}

/** Under this many devices a rate says too little to compare. */
const FEW = 100
/** Two rates this many standard errors apart are not chance, 95 in 100. */
const SURE = 1.96

function turned({ crashFree, against, opened }: VersionUse) {
  if (!crashFree || !against || !opened) return undefined
  if (Math.min(opened.value, against.devices) < FEW) return undefined
  const spread = (rate: number, count: number) => (rate * (1 - rate)) / count
  const more = crashFree.value - against.crashFree
  const chance = Math.sqrt(
    spread(crashFree.value, opened.value) +
      spread(against.crashFree, against.devices),
  )
  if (Math.abs(more) < SURE * chance || more === 0) {
    return { is: 'none' as const, text: 'Similar' }
  }
  return more > 0
    ? { is: 'ok' as const, text: 'Better' }
    : { is: 'need' as const, text: 'Worse' }
}

/** The three numbers a release is read by. */
export function useStats(
  own: VersionUse,
  release: Pick<Release, 'store' | 'rollout_fraction'>,
): Array<Stat> {
  const { testers, opened, installed, crashFree, against } = own
  const today = shareText(own.shares.at(-1))
  if (testers) {
    return [
      {
        title: 'Installed by',
        value: `${testers.installs} of ${testers.invited}`,
        note: 'testers, TestFlight',
      },
      {
        title: 'Opened',
        value: `${testers.sessions} times`,
        note: 'TestFlight',
      },
      {
        title: 'Crashes',
        value: String(testers.crashes),
        note: 'TestFlight',
      },
    ]
  }
  return [
    {
      title: 'Active on',
      value: opened ? activeText(opened) : 'Unknown',
      note: opened
        ? ['In 7 days', today && `${today} on the latest day`, toldBy(opened)]
            .filter(Boolean)
            .join(' · ')
        : 'Needs Crashlytics',
    },
    // Apple never says how many devices have a version.
    release.store === 'app_store'
      ? {
          title: 'Offered to',
          value: `${Math.round(release.rollout_fraction * PERCENT)}%`,
          note: 'App Store, and all who update by hand',
        }
      : {
          title: 'Installed on',
          value: installed ? devices(installed.value) : 'Not yet',
          note: installed
            ? toldBy(installed)
            : 'Google counts 3 to 7 days later',
        },
    {
      title: 'Crash-free',
      value: crashFree ? rateText(crashFree.value) : 'Unknown',
      turn: turned(own),
      note: crashFree
        ? [
            against &&
              `${against.name} had ${rateText(against.crashFree)} on the same days`,
            toldBy(crashFree),
          ]
            .filter(Boolean)
            .join(' · ')
        : 'Needs Crashlytics',
    },
  ]
}

const shortDay = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})

export const dayNames = (store: StoreUse): Array<string> =>
  store.days.map((day) => shortDay.format(day * 1000))

/** As many lines as can be told apart; the others are one. */
const LINES = 3

/** The version the page is about, or the newest, and the ones most have. */
export function useLines(store: StoreUse, code?: number): Array<ShareLine> {
  const drawn = store.versions.filter((each) =>
    each.shares.some((share) => (share ?? 0) >= 0.01),
  )
  const own =
    drawn.find((each) => each.code === code) ??
    (code === undefined ? drawn[0] : undefined)
  const top = (each: VersionUse) => Math.max(...each.shares.map((s) => s ?? 0))
  const shown = [
    ...(own ? [own] : []),
    ...drawn
      .filter((each) => each !== own)
      .toSorted((a, b) => top(b) - top(a))
      .slice(0, own ? LINES - 1 : LINES),
  ]
  const rest = drawn.filter((each) => !shown.includes(each))
  return [
    ...shown.map((each) => ({
      name: each.name,
      points: each.shares,
      own: each === own,
    })),
    ...(rest.length > 0
      ? [
          {
            name: 'Older',
            points: store.days.map((_, day) =>
              rest.reduce((sum, each) => sum + (each.shares[day] ?? 0), 0),
            ),
          },
        ]
      : []),
  ]
}

/** One key event beside the version before: fine, or far fewer do it. */
export function eventLine(event: KeyEvent) {
  const one = (share: number) => `${(share * PERCENT).toFixed(1)}%`
  const down = event.before > 0 ? 1 - event.share / event.before : 0
  return {
    own: one(event.share),
    before: one(event.before),
    // A tenth up or down is what one day is to the next.
    fell: down >= 0.1 ? `${Math.round(down * PERCENT)}% fewer` : undefined,
  }
}

/** Google Play counts people who used it, Crashlytics installations. */
export const activeText = ({ by, value }: Told): string =>
  by === 'Google Play' ? `${value.toLocaleString('en')} people` : devices(value)

export const devicesText = devices
