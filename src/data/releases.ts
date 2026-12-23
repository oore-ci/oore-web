// A release in words: where it stands in the store, what happens next, and
// what each action does. The wording follows apps/web/src/lib/releases.ts.
import type {
  Release,
  ReleaseAction,
  ReleaseHistoryEntry,
  ReleaseState,
} from '@oore/client/models'
import type { StateName, Stop } from '../kit'
import { span } from './time'

const STATE = {
  uploading: 'Uploading',
  processing: 'Processing',
  blocked: 'Blocked',
  in_review: 'In review',
  approved: 'Approved',
  rejected: 'Rejected',
  rolling: 'Rolling out',
  paused: 'Paused',
  halted: 'Halted',
  complete: 'Live',
  failed: 'Failed',
} satisfies Record<ReleaseState, string>

const PLAY_TRACK = new Map([
  ['internal', 'internal testing'],
  ['alpha', 'closed testing'],
  ['closed', 'closed testing'],
  ['beta', 'open testing'],
  ['open', 'open testing'],
  ['production', 'production'],
])

/** Only testers get what is on this track. */
const isTesting = (r: Pick<Release, 'store' | 'track'>): boolean =>
  r.store === 'app_store' ? r.track !== 'app_store' : r.track !== 'production'

/** A release still moving or waiting on someone. */
export const isLive = (r: Pick<Release, 'state'>): boolean =>
  r.state !== 'complete' && r.state !== 'failed'

/** The store's last refusal while Oore moves a live release forward. */
export const storeError = (
  r: Pick<Release, 'state' | 'store_error'>,
): string | undefined =>
  r.store_error && isLive(r) ? r.store_error : undefined

/** `WAITING_FOR_REVIEW` reads "Waiting for review". */
function storeStatus(
  r: Pick<Release, 'state' | 'store_status'>,
): string | undefined {
  if (!r.store_status || !isLive(r)) return undefined
  const words = r.store_status
    .toLowerCase()
    .split('_')
    .filter(Boolean)
    .join(' ')
  return words ? `${words[0].toUpperCase()}${words.slice(1)}` : undefined
}

export const percent = (fraction: number): string =>
  `${Math.round(fraction * 10_000) / 100}%`

export function versionLabel(
  r: Pick<Release, 'version_code' | 'version_name'>,
): string {
  const name = r.version_name ?? 'Unversioned'
  return r.version_code == null ? name : `${name} (${r.version_code})`
}

/** Where a release goes, in the store's words: "TestFlight · Beta". */
export function destination(r: Pick<Release, 'store' | 'track'>): string {
  if (r.store === 'app_store') {
    return r.track === 'app_store' ? 'App Store' : `TestFlight · ${r.track}`
  }
  return `Google Play · ${PLAY_TRACK.get(r.track) ?? r.track}`
}

/** A track as a row names it: "Production", "TestFlight · Beta". */
export function trackTitle(r: Pick<Release, 'store' | 'track'>): string {
  if (r.store === 'app_store') return destination(r)
  const name = PLAY_TRACK.get(r.track) ?? r.track
  return `${name[0].toUpperCase()}${name.slice(1)}`
}

/** The state in a word or two; the store's own while it reviews. */
export function stateLabel(r: Release): string {
  if (r.state === 'blocked') return STATE.blocked
  if (storeError(r)) return 'Needs attention'
  if (r.awaiting_approval) return 'Waiting for approval'
  const status = storeStatus(r)
  return r.state === 'in_review' && status ? status : STATE[r.state]
}

const BAD_STATES = new Set<ReleaseState>([
  'rejected',
  'failed',
  'halted',
  'blocked',
])

/** How a list draws the release: broken, waiting on you, moving, or done. */
export function releaseState(
  r: Release,
): 'bad' | 'need' | 'ok' | 'run' | 'wait' {
  if (BAD_STATES.has(r.state) || r.health === 'breached' || storeError(r))
    return 'bad'
  if (r.awaiting_approval || r.store_status === 'PENDING_DEVELOPER_RELEASE')
    return 'need'
  if (r.state === 'complete') return 'ok'
  return r.state === 'paused' ? 'wait' : 'run'
}

/** The release as a Dial: the disc is as large as the share that has it. */
export function releaseDial(r: Release): StateName {
  if (r.state === 'halted' || r.state === 'paused') return r.state
  const is = releaseState(r)
  if (is === 'bad' || is === 'need') return is
  if (r.state === 'complete') return 'live'
  if (r.state === 'rolling') return 'rollout'
  return r.state === 'in_review' ? 'review' : 'wait'
}

function soon(at: number, now: number): string {
  const s = at - now
  if (s <= 60) return 'any moment'
  if (s < 3600) return `in ${Math.round(s / 60)}m`
  if (s < 86_400) return `in ${Math.round(s / 3600)}h`
  return `in ${Math.round(s / 86_400)}d`
}

const APPLE_REVIEW = new Map([
  ['IN_REVIEW', 'Apple is reviewing it'],
  ['IN_BETA_REVIEW', 'Apple is reviewing it'],
  ['PENDING_DEVELOPER_RELEASE', 'Release it in App Store Connect'],
  ['READY_FOR_REVIEW', 'Submit it for review in App Store Connect'],
  ['PREPARE_FOR_SUBMISSION', 'Submit it for review in App Store Connect'],
])

/** One line on what happens next, without opening the release. */
export function nextStep(r: Release, now: number): string {
  const apple = r.store === 'app_store'
  if (r.state === 'blocked') {
    return apple
      ? 'Fix it in App Store Connect'
      : 'Send it for review in Play Console'
  }
  if (r.state === 'rejected') return 'Fix and resubmit'
  if (r.state === 'approved') {
    return r.store_status === 'PENDING_DEVELOPER_RELEASE'
      ? 'Approved; release it when ready'
      : 'Approved; releasing soon'
  }
  if (storeError(r)) {
    return apple
      ? 'Fix the issue in App Store Connect'
      : 'Fix the issue in the store'
  }
  if (r.awaiting_approval) return 'Waiting for approval'
  switch (r.state) {
    case 'uploading':
      return 'Uploading to the store'
    case 'processing':
      return apple ? 'Apple is processing the build' : 'Store is processing'
    case 'in_review':
      return !apple
        ? 'Waiting for store review'
        : (APPLE_REVIEW.get(r.store_status ?? '') ??
            "In Apple's queue; review hasn't started")
    case 'paused':
      return `Held at ${percent(r.rollout_fraction)} until resumed`
    case 'halted':
      return 'Stopped for new users until resumed'
    case 'complete':
      return isTesting(r) ? 'With every tester' : 'Live for all users'
    case 'failed':
      return 'Release failed'
    case 'rolling': {
      if (!apple && r.auto_rollout === false)
        return 'No schedule; raise it when ready'
      if (r.next_fraction == null) return 'Waiting to complete'
      const target = percent(r.next_fraction)
      return r.next_step_at
        ? `${target} ${soon(r.next_step_at, now)}`
        : `Next: ${target}`
    }
  }
}

/** One line for a list: how far it is and what comes next. */
export function standing(r: Release, now: number): string {
  const share = percent(r.rollout_fraction)
  if (r.state === 'rolling') return `${share} · ${nextStep(r, now)}`
  if (r.state === 'halted') {
    const crashes = crashLine(r)
    return crashes
      ? `Halted at ${share} · Crash rate ${crashes}`
      : `Halted at ${share}`
  }
  if (r.state === 'paused') return `Paused at ${share}`
  if (r.state === 'blocked' || r.state === 'rejected') {
    return `${STATE[r.state]} · ${nextStep(r, now)}`
  }
  return nextStep(r, now)
}

/** The newest release on each track of each store, and the ones before. */
export function byTrack(releases: ReadonlyArray<Release>) {
  const seen = new Set<string>()
  const current: Array<Release> = []
  const earlier: Array<Release> = []
  for (const r of releases.toSorted((a, b) => b.created_at - a.created_at)) {
    const key = `${r.store}:${r.track}`
    if (seen.has(key)) earlier.push(r)
    else {
      seen.add(key)
      current.push(r)
    }
  }
  return {
    appStore: current.filter((r) => r.store === 'app_store'),
    play: current.filter((r) => r.store === 'google_play'),
    earlier,
  }
}

/** The tracks of a store in the order a version moves along them. */
const ALONG = ['internal', 'alpha', 'closed', 'beta', 'open', 'production']

function alongTrack(r: Release): number {
  if (r.store === 'app_store') return r.track === 'app_store' ? 1 : 0
  const at = ALONG.indexOf(r.track)
  return at === -1 ? 0 : at
}

/** Each store's tracks, with the version that stands on each. */
export function lanesOf(releases: ReadonlyArray<Release>, now: number) {
  const { appStore, play } = byTrack(releases)
  const lane = (title: string, on: ReadonlyArray<Release>) => ({
    title,
    stops: on
      .toSorted((a, b) => alongTrack(a) - alongTrack(b))
      .map((release) => {
        const line = releaseLine(release, now, false)
        const share = percent(release.rollout_fraction)
        const said =
          release.state === 'complete'
            ? 'Live'
            : line.share === undefined
              ? (line.said ?? '')
              : line.said
                ? `${line.said} at ${share}`
                : share
        return {
          id: release.id,
          release,
          state: releaseDial(release),
          share: release.rollout_fraction,
          track: trackTitle(release).replace(' · ', ' '),
          version: versionLabel(release),
          said,
          bad: line.bad,
          next:
            release.state === 'rolling' ||
            release.state === 'blocked' ||
            release.state === 'rejected'
              ? line.rest
              : span(now - release.updated_at),
        }
      }),
  })
  return [lane('App Store', appStore), lane('Google Play', play)].filter(
    (each) => each.stops.length > 0,
  )
}

/** The steps still ahead, in a line: "50%, 100% every 24h". */
export function schedule(r: Release): string | undefined {
  if (r.auto_rollout === false) return undefined
  const ahead = (r.policy.steps ?? []).filter((s) => s > r.rollout_fraction)
  if (!ahead.length) return undefined
  const shares = ahead.map(percent).join(', ')
  return r.policy.interval_hours
    ? `${shares} every ${r.policy.interval_hours}h`
    : shares
}

/** The store's own words on why a release is stuck, a line each. */
export function storeSaid(r: Release): Array<string> {
  const said =
    storeError(r) ?? (r.state === 'complete' ? undefined : r.state_reason)
  return said ? said.split('\n').filter((line) => line.trim()) : []
}

/** Crash rate beside the rate that halts the rollout: "0.4%, limit 2%". */
export function crashLine(r: Release): string | undefined {
  if (r.crash_rate == null) return undefined
  const rate = percent(r.crash_rate)
  return r.crash_rate_threshold
    ? `${rate}, limit ${percent(r.crash_rate_threshold)}`
    : rate
}

const overLimit = (r: Release): boolean =>
  r.health === 'breached' ||
  (r.crash_rate != null &&
    r.crash_rate_threshold != null &&
    r.crash_rate > r.crash_rate_threshold)

/** Where the limit is drawn: halfway, so a rate past it has room to show. */
const LIMIT_AT = 0.5

/** The crash rate as a drawing: the limit in the middle of the line. */
export function crashShare(r: Release) {
  if (r.crash_rate == null) return undefined
  const limit = r.crash_rate_threshold ?? undefined
  return {
    rate: r.crash_rate,
    limit,
    share: limit ? (r.crash_rate / limit) * LIMIT_AT : r.crash_rate,
    limitAt: limit ? LIMIT_AT : undefined,
    over: limit !== undefined && r.crash_rate > limit,
  }
}

/** Actions in the order a person reaches for them; the first leads. */
const ORDER: Array<ReleaseAction> = [
  'approve',
  'release_now',
  'resubmit',
  'retry',
  'mark_sent_for_review',
  'raise',
  'resume',
  'pause',
  'complete',
  'attach_schedule',
  'detach_schedule',
  'pull_from_review',
  'mark_rejected',
  'halt',
]

export interface ActionCopy {
  verb: string
  /** Said after the version once it is done: "2.4.0 is halted". */
  done: string
  /** Asked before it is done. Absent where the action asks for a number. */
  ask?: { title: string; consequence: (release: Release) => string }
}

const ask = (
  verb: string,
  done: string,
  title: string,
  consequence: (r: Release) => string,
): ActionCopy => ({ verb, done, ask: { title, consequence } })

const store = (r: Release) =>
  r.store === 'app_store' ? 'App Store Connect' : 'Play Console'

export const ACTIONS = {
  approve: ask(
    'Approve',
    'is approved',
    'Approve release?',
    (r) =>
      `${versionLabel(r)} continues to ${destination(r).replace(' · ', ' ')}.`,
  ),
  raise: { verb: 'Raise', done: 'goes to more people' },
  resume: ask(
    'Resume',
    'goes on',
    'Resume rollout?',
    (r) =>
      `${versionLabel(r)} continues its schedule from ${percent(r.rollout_fraction)}.`,
  ),
  pause: ask(
    'Pause',
    'is paused',
    'Pause rollout?',
    (r) =>
      `${versionLabel(r)} stays at ${percent(r.rollout_fraction)} until resumed.`,
  ),
  complete: ask(
    'Release to everyone',
    'goes to everyone',
    'Release to everyone?',
    (r) => `${versionLabel(r)} goes to 100% of ${r.track} users.`,
  ),
  halt: ask(
    'Halt',
    'is halted',
    'Halt rollout?',
    (r) =>
      `New users of ${destination(r)} stop getting ${versionLabel(r)}; people who updated keep it.`,
  ),
  retry: { verb: 'Check again now', done: 'is being checked again' },
  release_now: ask(
    'Release now',
    'is on its way',
    'Release on the App Store now?',
    (r) => `${versionLabel(r)} goes live once Apple processes the request.`,
  ),
  resubmit: ask(
    'Resubmit for review',
    'is back in review',
    'Resubmit for review?',
    (r) => `${versionLabel(r)} goes back to App Review with the same build.`,
  ),
  pull_from_review: ask(
    'Pull from review',
    'left review',
    'Pull from review?',
    (r) =>
      `${versionLabel(r)} leaves App Review and waits to be submitted again.`,
  ),
  mark_sent_for_review: ask(
    'Mark sent for review',
    'is in review',
    'Did you send it for review?',
    (r) => `Oore follows ${versionLabel(r)} once it is sent in ${store(r)}.`,
  ),
  mark_rejected: ask(
    'Mark rejected',
    'is marked rejected',
    'Did Google reject it?',
    (r) => `Records that Google Play rejected ${versionLabel(r)}.`,
  ),
  attach_schedule: ask(
    'Manage rollout with Oore',
    'is managed by Oore now',
    'Manage this rollout with Oore?',
    (r) =>
      `Oore raises ${versionLabel(r)} on its schedule and halts it on crash spikes.`,
  ),
  detach_schedule: ask(
    'Stop scheduled steps',
    'stays where it is',
    'Stop scheduled steps?',
    (r) =>
      `${versionLabel(r)} stays at ${percent(r.rollout_fraction)} until someone raises it.`,
  ),
} satisfies Record<ReleaseAction, ActionCopy>

/** Actions that stop or undo something are never the page's way forward. */
const STOPS = new Set<ReleaseAction>([
  'halt',
  'pause',
  'pull_from_review',
  'mark_rejected',
  'detach_schedule',
])

/** What the daemon allows now, in order; the first that moves it on leads. */
export function offered(r: Release) {
  const allowed = ORDER.filter((a) => r.allowed_actions.includes(a))
  const lead = allowed.find((a) => !STOPS.has(a))
  // Stopping a rollout is never a menu away.
  const stop = lead === 'halt' ? undefined : allowed.find((a) => a === 'halt')
  return {
    lead,
    stop,
    rest: allowed.filter((a) => a !== lead && a !== stop),
  }
}

/** Why a typed rollout share cannot be sent, or nothing when it can. */
export function rolloutError(
  share: number,
  currentFraction: number,
): string | undefined {
  const current = Math.round(currentFraction * 10_000) / 100
  if (!Number.isFinite(share)) return 'Enter a number'
  if (share <= current) return `Enter more than the current ${current}%`
  return share > 100 ? 'Enter 100% or less' : undefined
}

/** What one history entry changed: "5% to 20%", "Rolling out". */
export function historyTitle(e: ReleaseHistoryEntry): string {
  const [from, to] = [e.from_fraction, e.to_fraction]
  if (from != null && to != null && from !== to) {
    return `${percent(from)} to ${percent(to)}`
  }
  return e.from_state ? STATE[e.to_state] : 'Created'
}

const HELD = new Set<ReleaseState>(['rolling', 'paused', 'halted'])

/** Whether some people already have it: only then is there a share to draw. */
export const isStaged = (r: Pick<Release, 'state'>): boolean =>
  HELD.has(r.state)

const URGENCY = { bad: 0, need: 1, run: 2, wait: 2, ok: 3 }

/**
 * Releases that have not reached everyone: the stopped ones first, then the
 * ones that wait for a person, then those moving on their own, the furthest
 * along first.
 */
export function movingReleases(
  releases: ReadonlyArray<Release>,
): Array<Release> {
  return releases
    .filter(isLive)
    .toSorted(
      (a, b) =>
        URGENCY[releaseState(a)] - URGENCY[releaseState(b)] ||
        Number(isStaged(b)) - Number(isStaged(a)) ||
        b.rollout_fraction - a.rollout_fraction ||
        b.created_at - a.created_at,
    )
}

/** What is out to everyone: the newest finished release of each track. */
export function liveReleases(releases: ReadonlyArray<Release>): Array<Release> {
  const newest = new Map<string, Release>()
  for (const r of releases) {
    if (r.state !== 'complete') continue
    const key = `${r.project_id}:${r.store}:${r.track}`
    const known = newest.get(key)
    if (!known || known.updated_at < r.updated_at) newest.set(key, r)
  }
  return [...newest.values()].toSorted(
    (a, b) =>
      (a.project_name ?? '').localeCompare(b.project_name ?? '') ||
      a.store.localeCompare(b.store) ||
      b.updated_at - a.updated_at,
  )
}

/** Where a release goes, in as few words as a row has room for. */
export function shortDestination(r: Pick<Release, 'store' | 'track'>): string {
  if (r.store === 'app_store') {
    return r.track === 'app_store' ? 'App Store' : `TestFlight ${r.track}`
  }
  return `Play ${PLAY_TRACK.get(r.track) ?? r.track}`
}

export interface ReleaseLine {
  /** The state, when the drawing does not already say it. */
  said: string | undefined
  bad: boolean
  /** Where it goes and what comes next. */
  rest: string
  /** How many people have it, once some do. */
  share: number | undefined
}

/** A release as the second line of a row. */
export function releaseLine(
  r: Release,
  now: number,
  /** Left out on a page that already says where. */
  where = true,
): ReleaseLine {
  const bad = releaseState(r) === 'bad'
  const share = isStaged(r) ? r.rollout_fraction : undefined
  const crashes = crashLine(r)
  const next =
    r.state === 'halted' && crashes
      ? `crash rate ${crashes}`
      : r.state === 'in_review' && r.typical_review_seconds
        ? `usually ${soon(now + r.typical_review_seconds, now).slice(3)}`
        : lower(nextStep(r, now))
  return {
    said:
      (r.state === 'rolling' && !bad) || r.state === 'complete'
        ? undefined
        : stateLabel(r),
    bad,
    rest: [where ? shortDestination(r) : undefined, next]
      .filter(Boolean)
      .join(' · '),
    share,
  }
}

/** A sentence that goes on after a dot. Names keep their capital. */
function lower(text: string): string {
  return /^(?:Apple|Oore|In Apple)/.test(text)
    ? text
    : `${text[0].toLowerCase()}${text.slice(1)}`
}

/** Where a release is, as a list has room for it: "Google Play". */
export function placeOf(r: Pick<Release, 'store' | 'track'>): string {
  if (r.store === 'app_store') return destination(r).replace(' ·', '')
  return r.track === 'production' ? 'Google Play' : trackTitle(r)
}

const OPEN_TO = new Map([
  ['app_store', 'is live'],
  ['production', 'is live'],
])

/** "In review" covers more at Apple than being looked at. */
const APPLE_STANDS = new Map([
  ['IN_REVIEW', 'is in review'],
  ['IN_BETA_REVIEW', 'is in review'],
  ['PENDING_DEVELOPER_RELEASE', 'is approved'],
  ['READY_FOR_REVIEW', 'is not submitted yet'],
  ['PREPARE_FOR_SUBMISSION', 'is not submitted yet'],
])

/** What a release does now, after its version. */
function doing(r: Release): string {
  const share = percent(r.rollout_fraction)
  if (r.state === 'halted') return `stopped at ${share}`
  if (r.state === 'paused') return `paused at ${share}`
  if (r.state === 'complete') {
    const live = OPEN_TO.get(r.track)
    if (live) return live
    return r.store === 'app_store'
      ? 'is on TestFlight'
      : `is in ${PLAY_TRACK.get(r.track) ?? r.track}`
  }
  if (r.state === 'rejected') return 'was rejected'
  if (r.state === 'failed') return 'did not go out'
  if (r.state === 'blocked') return 'is blocked'
  if (storeError(r)) return 'needs attention'
  if (r.awaiting_approval) return 'waits for approval'
  if (r.state === 'rolling') return `is with ${share} of users`
  if (r.state === 'approved') return 'is approved'
  if (r.state !== 'in_review') return `is ${lower(STATE[r.state])}`
  return r.store === 'app_store'
    ? (APPLE_STANDS.get(r.store_status ?? '') ?? 'waits for review')
    : 'is in review'
}

/** A release as a sentence, and what else matters about it. */
export function releaseSays(r: Release, now: number) {
  const crashes = crashLine(r)?.split(',')[0]
  const next =
    r.state === 'halted'
      ? overLimit(r)
        ? crashes && `crash rate ${crashes}`
        : 'until somebody resumes it'
      : r.state === 'complete'
        ? undefined
        : lower(nextStep(r, now))
  return {
    title: `${r.version_name ?? 'A build'} ${doing(r)}`,
    meta: [placeOf(r), next].filter(Boolean).join(', '),
  }
}

const HOUR = 3600

/** A release's way to everyone, a stop for each step it takes. */
export function stopsOf(r: Release, now: number): Array<Stop> {
  const held = r.state === 'halted' || r.state === 'paused'
  const since = held ? '' : span(now - r.updated_at)
  if (held || r.state === 'rolling') {
    const shares = [
      ...new Set([...(r.policy.steps ?? []), r.rollout_fraction, 1]),
    ].toSorted((a, b) => a - b)
    let ahead = -1
    return shares.map((share) => {
      const title = percent(share)
      if (share < r.rollout_fraction) return { title, is: 'done' }
      if (share === r.rollout_fraction) {
        return {
          title,
          is:
            r.state === 'halted' && overLimit(r)
              ? 'stop'
              : held
                ? 'held'
                : 'now',
          note: held
            ? STATE[r.state]
            : since === 'now'
              ? 'Just now'
              : `For ${since}`,
        }
      }
      ahead += 1
      const at =
        !held && r.next_step_at && r.auto_rollout !== false
          ? r.next_step_at + ahead * (r.policy.interval_hours ?? 0) * HOUR
          : undefined
      return { title, is: 'next', note: at ? soon(at, now) : undefined }
    })
  }
  const tests = r.store === 'app_store' && r.track !== 'app_store'
  const names = tests
    ? ['Sent', 'Processed', 'With testers']
    : ['Sent', 'Reviewed', 'Live']
  const at =
    r.state === 'complete'
      ? names.length
      : r.state === 'uploading' || r.state === 'failed'
        ? 0
        : r.state === 'approved'
          ? 2
          : 1
  const bad = releaseState(r) === 'bad'
  return names.map((title, index) =>
    index < at
      ? { title, is: 'done' }
      : index > at
        ? { title, is: 'next' }
        : {
            title,
            is: bad ? 'stop' : 'now',
            note: bad ? stateLabel(r) : since,
          },
  )
}

/** Stopped until a person does something about it. */
export const isStopped = (r: Release): boolean =>
  releaseState(r) === 'bad' || r.state === 'paused'
