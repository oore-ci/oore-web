// The channels a version goes out on, named alike for both stores: the App
// Store is stable and TestFlight is beta, as on Google Play's tracks.
import type {
  Release,
  ReleaseStore,
  StoreVersionUse,
  VersionUse,
} from '@oore/client/models'
import type { Tone } from '../kit'
import { isDraft, isReplaced, percent, versionLabel } from './releases'
import { isBuildOf } from './version-use'

/** The one most people get comes first. */
export const CHANNELS = [
  { name: 'Stable', tone: 1 },
  { name: 'Beta', tone: 2 },
  { name: 'Alpha', tone: 3 },
  { name: 'Internal', tone: 4 },
] as const satisfies ReadonlyArray<{ name: string; tone: Tone }>

export type ChannelName = (typeof CHANNELS)[number]['name']

const PLAY = new Map<string, ChannelName>([
  ['production', 'Stable'],
  ['beta', 'Beta'],
  ['open', 'Beta'],
  ['internal', 'Internal'],
])

/** Every other track of Google Play is a closed test, whatever its name. */
function channelOf(r: Pick<Release, 'store' | 'track'>): ChannelName {
  if (r.store === 'app_store')
    return r.track === 'app_store' ? 'Stable' : 'Beta'
  return PLAY.get(r.track) ?? 'Alpha'
}

/** Somebody got it from the store, whether it goes on or was stopped. */
const wentOut = (r: Release): boolean =>
  ['complete', 'rolling', 'paused', 'halted'].includes(r.state) &&
  !isDraft(r) &&
  !isReplaced(r)

/** Codes only go up on Google Play; Apple's builds count anew each version. */
const later = (a: Release, b: Release): number =>
  (a.store === 'google_play'
    ? (b.version_code ?? 0) - (a.version_code ?? 0)
    : 0) || b.created_at - a.created_at

/** The newest version of a store and the channels that have it. */
export interface Latest {
  store: ReleaseStore
  release: Release
  /** The first is the one most people get it from. */
  channels: Array<ChannelName>
}

/**
 * The newest version on each channel of each store. A version on two of them
 * is one, since nobody can tell which channel a device has it from.
 */
export function latestVersions(
  releases: ReadonlyArray<Release>,
): Array<Latest> {
  const out = releases.filter(wentOut).toSorted(later)
  const found: Array<Latest> = []
  for (const store of ['google_play', 'app_store'] as const) {
    for (const { name } of CHANNELS) {
      const release = out.find(
        (r) => r.store === store && channelOf(r) === name,
      )
      if (!release) continue
      const same = found.find(
        (each) =>
          each.store === store &&
          versionLabel(each.release) === versionLabel(release),
      )
      if (same) same.channels.push(name)
      else found.push({ store, release, channels: [name] })
    }
  }
  return found
}

/** The counted versions a channel's newest release is: one, but for Apple's. */
export const countedOf = (
  { release }: Latest,
  versions: ReadonlyArray<VersionUse>,
): Array<VersionUse> =>
  versions.filter((version) => isBuildOf(version, release))

/** Which of the newest versions this is, if it is one. */
export const latestOf = (
  latest: ReadonlyArray<Latest>,
  store: Pick<StoreVersionUse, 'store'>,
  version: VersionUse,
): Latest | undefined =>
  latest.find(
    (each) => each.store === store.store && isBuildOf(version, each.release),
  )

/** How far it is let out: "20%", "Halted at 5%". */
export function rolloutText(r: Release): string {
  const share = percent(r.state === 'complete' ? 1 : r.rollout_fraction)
  if (r.state === 'halted')
    return r.store === 'app_store' ? 'Removed' : `Halted at ${share}`
  return r.state === 'paused' ? `Paused at ${share}` : share
}
