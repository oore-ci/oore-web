// Getting a finished build into a store: how it stands with each one, and
// what to send. Pure rules; the request is in `sending-actions.ts`.
import type {
  BuildDestination,
  BuildRetryRef,
  ProjectEnvironment,
  Release,
  ReleaseStore,
  SendBuildRequest,
} from '@oore/client/models'
import { APP_STORE, PLAY_TRACKS } from './path'
import { destination, releaseDial, stateLabel } from './releases'
import type { StateName } from '../kit'

export const STORE_NAMES = {
  google_play: 'Google Play',
  app_store: 'App Store',
} satisfies Record<ReleaseStore, string>

const STEPS = {
  google_play: 'publish-play',
  app_store: 'publish-app-store',
} satisfies Record<ReleaseStore, string>

/** What a person can do about a store that does not have the build yet. */
export type SendStep = 'send' | 'bundle' | 'signing'

export interface StoreRow {
  key: string
  store: ReleaseStore
  title: string
  meta?: string
  href?: string
  badge?: { is: StateName; text: string }
  step?: SendStep
}

const NO_FILE = {
  google_play: { step: 'bundle', meta: 'Needs an App Bundle, .aab' },
  app_store: { step: 'signing', meta: 'Needs an app signed for the store' },
} satisfies Record<ReleaseStore, { step: SendStep; meta: string }>

/** The last upload of this build that a store refused, while it matters. */
function failedUpload(
  retries: ReadonlyArray<BuildRetryRef>,
  store: ReleaseStore,
): BuildRetryRef | undefined {
  const last = retries.find((each) => each.retry_steps.includes(STEPS[store]))
  return last?.status === 'failed' ? last : undefined
}

function waiting(
  at: BuildDestination,
  retries: ReadonlyArray<BuildRetryRef>,
  buildHref: (id: string) => string,
): StoreRow {
  const row = {
    key: at.store,
    store: at.store,
    title: STORE_NAMES[at.store],
  }
  if (at.state === 'sending' || at.state === 'sent') {
    return {
      ...row,
      href: at.build_id ? buildHref(at.build_id) : undefined,
      badge:
        at.state === 'sent'
          ? { is: 'ok', text: 'Sent' }
          : { is: 'run', text: 'Sending' },
    }
  }
  if (at.state === 'no_file') return { ...row, ...NO_FILE[at.store] }
  const failed = failedUpload(retries, at.store)
  return {
    ...row,
    step: 'send',
    meta: at.state === 'not_connected' ? 'Not connected yet' : undefined,
    ...(failed && {
      href: buildHref(failed.id),
      badge: { is: 'bad' as const, text: `#${failed.build_number} failed` },
    }),
  }
}

/** The builds whose releases are this build's own files. */
export function carriers(
  buildId: string,
  destinations: ReadonlyArray<BuildDestination>,
): Set<string> {
  return new Set([
    buildId,
    ...destinations.flatMap((at) => (at.build_id ? [at.build_id] : [])),
  ])
}

/**
 * A row for each store: the releases of a store that has the build, else
 * how the build stands with it.
 */
export function storeRows(
  releases: ReadonlyArray<Release>,
  destinations: ReadonlyArray<BuildDestination>,
  retries: ReadonlyArray<BuildRetryRef>,
  hrefs: { build: (id: string) => string; release: (id: string) => string },
  now: number,
): Array<StoreRow> {
  const there = releases.map((release): StoreRow => ({
    key: release.id,
    store: release.store,
    title: destination(release),
    href: hrefs.release(release.id),
    badge: { is: releaseDial(release, now), text: stateLabel(release, now) },
  }))
  const left = destinations
    .filter((at) => !releases.some((release) => release.store === at.store))
    .map((at) => waiting(at, retries, hrefs.build))
  return [...there, ...left]
}

export interface SendEdit {
  track: string
  /** TestFlight groups, with commas between. */
  groups: string
  /** Google Play: a draft that nobody gets yet. */
  held: boolean
  /** Google Play: the share of people that gets it first. */
  percent: number
}

const ALL = 100
const TESTFLIGHT = 'testflight'
export const APPLE_PLACES = [
  { id: TESTFLIGHT, title: 'TestFlight' },
  { id: APP_STORE, title: 'App Store, to review later' },
]

/** The tracks to offer: Google's own, and the app's own by name. */
export function playPlaces(steps: ReadonlyArray<ProjectEnvironment>) {
  const own = steps
    .filter(
      (step) =>
        step.store === 'google_play' &&
        step.track !== 'beta' &&
        !PLAY_TRACKS.some((track) => track.id === step.track),
    )
    .map((step) => ({ id: step.track, title: step.track }))
  return [
    ...PLAY_TRACKS,
    ...own.filter(
      (track, at) => own.findIndex((each) => each.id === track.id) === at,
    ),
  ]
}

/** The first place on the app's own path, else the one with least reach. */
export function newSend(
  store: ReleaseStore,
  steps: ReadonlyArray<ProjectEnvironment>,
): SendEdit {
  const first = steps.find((step) => step.store === store)
  const edit = { groups: '', held: false, percent: ALL }
  if (store === 'google_play') {
    const track = first?.track === 'beta' ? 'open' : first?.track
    return { ...edit, track: track ?? 'internal' }
  }
  return first && first.track !== APP_STORE
    ? { ...edit, track: TESTFLIGHT, groups: first.track }
    : { ...edit, track: TESTFLIGHT }
}

/** Google only opens a release step by step where the public gets it. */
export const isGradual = (edit: Pick<SendEdit, 'track' | 'held'>): boolean =>
  !edit.held && (edit.track === 'production' || edit.track === 'open')

export const isTestflight = (edit: Pick<SendEdit, 'track'>): boolean =>
  edit.track === TESTFLIGHT

export function sendAsk(store: ReleaseStore, edit: SendEdit): SendBuildRequest {
  if (store === 'app_store') {
    const groups = isTestflight(edit) ? edit.groups.split(',') : []
    return {
      store,
      track: edit.track,
      testflight_groups: groups
        .map((group) => group.trim())
        .filter((group) => group !== ''),
    }
  }
  const part = isGradual(edit) && edit.percent > 0 && edit.percent < ALL
  return {
    store,
    track: edit.track,
    draft: edit.held,
    rollout_percent: part ? edit.percent : undefined,
  }
}
