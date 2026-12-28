// A release in words: where it stands in the store, what happens next, and
// who has to do something about it. What each action does is in
// `release-decisions.ts`.
import type {
  Release,
  ReleaseHistoryEntry,
  ReleaseState,
} from '@oore/client/models'
import type { App, StateName, Stop } from '../kit'
import { testflightEnds } from './testflight-expiry'
import { HOUR, ago, span } from './time'
import { submissionLine } from './submission'
import { joinMeta, sentence } from './words'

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
  return `Google Play · ${trackTitle(r)}`
}

/** A track as a row names it: "Production", "TestFlight · Beta". */
export function trackTitle(r: Pick<Release, 'store' | 'track'>): string {
  if (r.store === 'app_store') return destination(r)
  const name = PLAY_TRACK.get(r.track) ?? r.track
  return sentence(name)
}

/** Apple's word for what Oore calls approved: not all of it waits for you. */
const APPROVED = new Map([
  ['PENDING_APPLE_RELEASE', 'Scheduled'],
  ['PROCESSING_FOR_DISTRIBUTION', 'Going live'],
  ['PROCESSING_FOR_APP_STORE', 'Going live'],
])

/** A person took it out of review. The daemon files that under rejected. */
export const isPulled = (r: Pick<Release, 'state' | 'store_status'>): boolean =>
  r.state === 'rejected' && r.store_status === 'DEVELOPER_REJECTED'

/** On Google Play as a draft: nobody has it, and nothing was stopped. */
export const isDraft = (
  r: Pick<Release, 'rollout_fraction' | 'state' | 'store'>,
): boolean =>
  r.store === 'google_play' && r.state === 'paused' && r.rollout_fraction === 0

/** The daemon closes a release as finished when a newer one took its place. */
export const isReplaced = (
  r: Pick<Release, 'state' | 'state_reason'>,
): boolean =>
  r.state === 'complete' && (r.state_reason ?? '').startsWith('Superseded')

/** Testers can no longer open a TestFlight build after its 90 days. */
const hasEnded = (r: Release, now: number): boolean =>
  r.state === 'complete' && (testflightEnds(r) ?? now + 1) <= now

/** The state in a word or two; the store's own while it reviews. */
export function stateLabel(r: Release, now: number): string {
  if (r.state === 'blocked') return STATE.blocked
  if (storeError(r)) return 'Needs attention'
  if (r.awaiting_approval) return 'Waiting for approval'
  if (isPulled(r)) return 'Pulled from review'
  if (isDraft(r)) return 'Draft'
  if (isReplaced(r)) return 'Replaced'
  if (hasEnded(r, now)) return 'Expired'
  if (r.state === 'halted' && r.store === 'app_store')
    return 'Removed from sale'
  if (r.state === 'approved')
    return APPROVED.get(r.store_status ?? '') ?? STATE.approved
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
  if (isPulled(r)) return 'need'
  if (BAD_STATES.has(r.state) || storeError(r)) return 'bad'
  // The rate was measured while it opened up; it says nothing of a done one.
  if (r.health === 'breached' && isLive(r)) return 'bad'
  if (r.awaiting_approval || r.store_status === 'PENDING_DEVELOPER_RELEASE')
    return 'need'
  if (r.state === 'complete') return 'ok'
  return r.state === 'paused' ? 'wait' : 'run'
}

/**
 * It opens up, whatever its crash rate: over its limit the rate is red, and
 * the state is not.
 */
const rolls = (r: Release): boolean =>
  r.state === 'rolling' && !storeError(r) && !r.awaiting_approval

/** The release as a Dial: the disc is as large as the share that has it. */
export function releaseDial(r: Release, now: number): StateName {
  if (r.state === 'halted' || r.state === 'paused') return r.state
  if (rolls(r)) return 'rollout'
  const is = releaseState(r)
  if (is === 'bad' || is === 'need') return is
  if (isReplaced(r) || hasEnded(r, now)) return 'skip'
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

const APPLE_WANTS = new Map([
  ['READY_FOR_REVIEW', 'Submit it in App Store Connect'],
  ['PREPARE_FOR_SUBMISSION', 'Submit it in App Store Connect'],
  ['PENDING_CONTRACT', 'Accept the agreement in App Store Connect'],
])

/**
 * What Oore wrote down after asking Apple for something. Apple's answer
 * comes with the next reading, and until then the state is the old one.
 */
const ASKED = new Map([
  [
    'Submitted the version for App Review again',
    'Submitted again; Apple has not answered yet',
  ],
  [
    'Asked App Store Connect to release the approved version now',
    'Release asked for; Apple has not answered yet',
  ],
  [
    'Took the version out of App Review',
    'Taken out of review; Apple has not answered yet',
  ],
])

/** What was asked of the store and is not in the state yet. */
export const askedOfStore = (
  r: Pick<Release, 'state' | 'state_reason' | 'store'>,
): string | undefined =>
  r.store === 'app_store' && isLive(r)
    ? ASKED.get(r.state_reason ?? '')
    : undefined

/** Whose turn it is: a person's, or the store's by name. */
export function whoseMove(
  r: Release,
): 'person' | 'Apple' | 'Google' | undefined {
  const theirs = r.store === 'app_store' ? 'Apple' : 'Google'
  if (askedOfStore(r)) return theirs
  if (storeError(r) || r.awaiting_approval) return 'person'
  switch (r.state) {
    case 'blocked':
    case 'rejected':
    case 'halted':
    case 'paused':
      return 'person'
    case 'approved':
      return r.store_status === 'PENDING_DEVELOPER_RELEASE' ? 'person' : theirs
    case 'processing':
    case 'in_review':
      return theirs
    default:
      return undefined
  }
}

/** "With Apple 6h, usually 1d". */
function withStore(r: Release, now: number): string {
  const store = r.store === 'app_store' ? 'Apple' : 'Google'
  const since = span(now - r.updated_at)
  const usual = r.typical_review_seconds
  return [
    since === 'now' ? `With ${store}` : `With ${store} ${since}`,
    usual && `usually ${span(usual)}`,
  ]
    .filter(Boolean)
    .join(', ')
}

function whenApproved(r: Release): string {
  switch (r.store_status) {
    case 'PENDING_DEVELOPER_RELEASE':
      return 'Release it when ready'
    case 'PENDING_APPLE_RELEASE':
      return 'Apple releases it on its date'
    case 'PROCESSING_FOR_DISTRIBUTION':
    case 'PROCESSING_FOR_APP_STORE':
      return 'Apple is preparing it for the App Store'
    default:
      return 'Approved by the store'
  }
}

function whenRejected(r: Release): string {
  if (isPulled(r)) return 'Submit it again when ready'
  if (r.store === 'google_play')
    return 'Fix it in Play Console, or send a new build'
  return r.store_status === 'INVALID_BINARY'
    ? 'Send a new build'
    : 'Answer in App Store Connect, or send a new build'
}

/** "Day 4 of 7", in Apple's phased release. */
function phasedDay(r: Release): string | undefined {
  const day = r.phased_release?.day
  return day ? `Day ${day} of 7` : undefined
}

function heldAt(r: Release): string {
  const at = `at ${percent(r.rollout_fraction)}`
  const day = r.phased_release?.day
  return day ? `on day ${day} of 7 ${at}` : at
}

/** Apple's phased release and what Oore does with it, as a release's facts. */
export function phasedFacts(
  r: Release,
): Array<{ label: string; value: string }> {
  const phased = r.phased_release
  if (!phased) return []
  const day = phasedDay(r)
  const policy = r.policy.phased_release_policy
  return [
    {
      label: 'Phased release',
      value: day
        ? joinMeta(day, phased.percent != null && `${phased.percent}%`)
        : 'Not started',
    },
    ...(policy
      ? [
          {
            label: 'Everyone early',
            value: joinMeta(
              `From day ${policy.min_day ?? 3}`,
              `hangs up to ${policy.max_hang_rate} s/hr`,
              `launch up to ${policy.max_launch_time_ms} ms`,
            ),
          },
        ]
      : []),
    ...(policy && phased.policy_note
      ? [{ label: 'Why not yet', value: sentence(phased.policy_note) }]
      : []),
  ]
}

function whenRolling(r: Release, now: number, frozen: boolean): string {
  if (r.store === 'app_store') {
    const day = phasedDay(r)
    return day ? `${day}, raised daily` : 'Apple raises it a step each day'
  }
  if (r.auto_rollout === false) return 'Raise it when ready'
  if (r.next_fraction == null) return 'Waiting to complete'
  const target = percent(r.next_fraction)
  if (frozen) return `${target} waits for the freeze to lift`
  // The daemon takes no step while it cannot see the crash rate.
  if (r.state_reason?.startsWith('Rollout held'))
    return `${target} waits for a crash rate`
  return r.next_step_at
    ? `${target} ${soon(r.next_step_at, now)}`
    : `Next: ${target}`
}

/**
 * One line on what happens next, without opening the release. A freeze holds
 * the schedule, so a frozen app's next step has no time.
 */
export function nextStep(r: Release, now: number, frozen = false): string {
  const apple = r.store === 'app_store'
  const asked = askedOfStore(r) ?? submissionLine(r)
  if (asked) return asked
  if (r.state === 'blocked') {
    if (!apple) return 'Send it for review in Play Console'
    return r.store_error
      ? 'Fix it in App Store Connect'
      : (APPLE_WANTS.get(r.store_status ?? '') ?? 'Fix it in App Store Connect')
  }
  if (r.state === 'rejected') return whenRejected(r)
  if (storeError(r)) {
    return apple
      ? 'Fix the issue in App Store Connect'
      : 'Fix the issue in Play Console'
  }
  if (r.state === 'approved') return whenApproved(r)
  if (r.awaiting_approval) return 'Waiting for approval'
  switch (r.state) {
    case 'uploading':
      return 'Oore is sending it to the store'
    case 'processing':
      return apple ? 'Apple is processing the build' : 'Store is processing'
    case 'in_review':
      return withStore(r, now)
    case 'paused':
      return isDraft(r)
        ? 'Nobody has it until someone starts it'
        : `Held ${heldAt(r)} until resumed`
    case 'halted':
      return apple
        ? 'Nobody new can get it on the App Store'
        : 'Nobody new gets it until someone resumes it'
    case 'complete':
      if (isReplaced(r)) return 'A newer version took its place'
      if (hasEnded(r, now)) return 'Testers can no longer open it'
      return isTesting(r) ? 'With every tester' : 'With everyone'
    case 'failed':
      return r.state_reason?.startsWith('No longer on')
        ? 'Discarded or replaced in Play Console'
        : 'Never reached the store'
    case 'rolling':
      return whenRolling(r, now, frozen)
  }
}

/** What a card says under its bar: what broke it, or what comes next. */
export function cardNote(r: Release, now: number, frozen = false): string {
  const crashes =
    isStaged(r) && r.store === 'google_play' && overLimit(r)
      ? crashLine(r)
      : undefined
  return crashes ? `Crash rate ${crashes}` : nextStep(r, now, frozen)
}

/** The way to the store is the button beside it: what else there is to say. */
const AT_THE_STORE = / in (?:App Store Connect|Play Console)/
const BY_THE_BUTTON = /^(?:Fix it|Fix the issue|Answer)(?:, )?/

/** The same beside a button that opens the store. */
export function tileNote(
  r: Release,
  now: number,
  frozen: boolean,
  opens: boolean,
): string {
  const note = cardNote(r, now, frozen)
  return opens
    ? note
        .replace(AT_THE_STORE, '')
        .replace(BY_THE_BUTTON, '')
        .replace(/^or send/, 'or')
    : note
}

/**
 * The line under a release's title: since when it stands there, and what is
 * to be done: "Halted 6h ago. Nobody new gets it."
 */
export function moveLine(r: Release, now: number, frozen = false): string {
  const next = nextStep(r, now, frozen)
  if (whoseMove(r) !== 'person') return next
  const back = ago(now - r.updated_at)
  if (r.awaiting_approval) {
    // Who may do nothing here is not told to.
    return r.allowed_actions.includes('approve')
      ? `Asked ${back}. Approve it when ready.`
      : `Asked ${back}. Someone has to approve it.`
  }
  const what =
    r.state === 'halted' && r.store === 'google_play'
      ? 'Nobody new gets it'
      : next
  // An issue the store has with a live release has no state of its own.
  return storeError(r) && r.state !== 'blocked' && r.state !== 'rejected'
    ? `${what}.`
    : `${stateLabel(r, now)} ${back}. ${what}.`
}

/** The tracks of a store in the order a version moves along them. */
const ALONG = ['internal', 'alpha', 'closed', 'beta', 'open', 'production']

function alongTrack(r: Release): number {
  if (r.store === 'app_store') return r.track === 'app_store' ? 1 : 0
  const at = ALONG.indexOf(r.track)
  return at === -1 ? 0 : at
}

/** The newest release on each track of each store, the App Store's first. */
export function inStores(releases: ReadonlyArray<Release>, now: number) {
  const newest = new Map<string, Release>()
  for (const r of releases.toSorted((a, b) => b.created_at - a.created_at)) {
    const key = `${r.store}:${r.track}`
    if (!newest.has(key)) newest.set(key, r)
  }
  return [...newest.values()]
    .toSorted(
      (a, b) => a.store.localeCompare(b.store) || alongTrack(a) - alongTrack(b),
    )
    .map((release) => {
      const line = releaseLine(release, now)
      const share = percent(release.rollout_fraction)
      const said =
        line.share === undefined
          ? line.said
          : release.state === 'rolling' && !line.bad
            ? share
            : `${line.said} at ${share}`
      return {
        id: release.id,
        release,
        state: releaseDial(release, now),
        share: release.rollout_fraction,
        said,
        bad: line.bad,
      }
    })
}

export interface Standing {
  release: Release
  /** The path's name for where it stands, or the store's own. */
  place: string
  /** The step of the path it stands on. */
  stepId: string | undefined
}

interface PathStep {
  id: string
  name: string
  store: Release['store']
  track: string
}

/**
 * What stands on an app's tracks now, a store at a time: the path's steps
 * in their order, then the other tracks. A version that is still live while
 * a newer one is on its way stands there too, under the newer one.
 */
export function standings(
  releases: ReadonlyArray<Release>,
  steps: ReadonlyArray<PathStep>,
) {
  const stepAt = (r: Release) => {
    const own = steps.findIndex((step) => step.id === r.environment_id)
    return own === -1
      ? steps.findIndex(
          (step) => step.store === r.store && step.track === r.track,
        )
      : own
  }
  const tracks = new Map<string, Array<Release>>()
  for (const r of releases.toSorted((a, b) => b.created_at - a.created_at)) {
    const key = `${r.store}:${r.track}`
    tracks.set(key, [...(tracks.get(key) ?? []), r])
  }
  const shown = [...tracks.values()].flatMap((here) => {
    const newest = here[0]
    const at = stepAt(newest)
    const place = steps[at]?.name ?? trackTitle(newest)
    const live =
      newest.state === 'complete'
        ? undefined
        : here.find((r) => r.state === 'complete' && !isReplaced(r))
    return [newest, ...(live ? [live] : [])].map((release) => ({
      release,
      place,
      stepId: steps[at]?.id,
      order: at === -1 ? steps.length + alongTrack(newest) : at,
    }))
  })
  shown.sort((a, b) => a.order - b.order)
  const standing = new Set(shown.map((each) => each.release.id))
  const of = (store: Release['store']): Array<Standing> =>
    shown
      .filter((each) => each.release.store === store)
      .map(({ release, place, stepId }) => ({ release, place, stepId }))
  return {
    play: of('google_play'),
    appStore: of('app_store'),
    earlier: [...tracks.values()]
      .flat()
      .filter((r) => !standing.has(r.id))
      .toSorted((a, b) => b.created_at - a.created_at)
      .map((release) => ({
        release,
        place: steps[stepAt(release)]?.name ?? trackTitle(release),
        stepId: undefined,
      })),
  }
}

/** One row a version: where it is furthest along, and the other places. */
export function byVersion(
  rows: ReadonlyArray<Standing>,
  above: ReadonlyArray<Standing> = [],
): Array<Standing> {
  const key = (r: Release) => `${r.store} ${versionLabel(r)}`
  const told = new Set(above.map((each) => key(each.release)))
  const seen = new Map<string, Array<Standing>>()
  for (const row of rows) {
    const at = key(row.release)
    if (!told.has(at)) seen.set(at, [...(seen.get(at) ?? []), row])
  }
  return [...seen.values()].map((same) => {
    const along = same.toSorted(
      (a, b) =>
        Number(isLive(b.release)) - Number(isLive(a.release)) ||
        alongTrack(b.release) - alongTrack(a.release),
    )
    const furthest = along[0]
    const others = same.filter((row) => row !== furthest)
    // A version stopped in another place says so there too.
    const also = others.map(({ release, place }) =>
      isLive(release)
        ? `${STATE[release.state].toLowerCase()} on ${place}`
        : `also on ${place}`,
    )
    return { ...furthest, place: [furthest.place, ...also].join(', ') }
  })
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

/** Why a release is stuck, in the store's words where it gave some. */
export function storeSaid(r: Release): Array<string> {
  // In any other state the reason is Oore's own note, not a refusal.
  const refused =
    r.state === 'blocked' || r.state === 'rejected' || r.state === 'failed'
  const said =
    storeError(r) ??
    (refused && !askedOfStore(r) && !isPulled(r) ? r.state_reason : undefined)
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

export const overLimit = (r: Release): boolean =>
  r.health === 'breached' ||
  (r.crash_rate != null &&
    r.crash_rate_threshold != null &&
    r.crash_rate >= r.crash_rate_threshold)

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
    over: limit !== undefined && r.crash_rate >= limit,
  }
}

/** What one history entry changed: "5% to 20%", "Rolling out". */
export function historyTitle(e: ReleaseHistoryEntry): string {
  const [from, to] = [e.from_fraction, e.to_fraction]
  if (from != null && to != null && from !== to) {
    return `${percent(from)} to ${percent(to)}`
  }
  return e.from_state ? STATE[e.to_state] : 'Created'
}

const HALTED_BY = /^crash rate ([\d.]+)% reached the ([\d.]+)% threshold$/

/** Why it changed. The daemon's own note on a halt reads like every rate. */
export function historyReason(
  e: Pick<ReleaseHistoryEntry, 'reason'>,
): string | undefined {
  const [, rate, limit] = HALTED_BY.exec(e.reason ?? '') ?? []
  return rate && limit
    ? `crash rate ${Number(rate)}%, limit ${Number(limit)}%`
    : (e.reason ?? undefined)
}

const HELD = new Set<ReleaseState>(['rolling', 'paused', 'halted'])

/** Whether some people already have it: only then is there a share to draw. */
export const isStaged = (r: Pick<Release, 'state'>): boolean =>
  HELD.has(r.state)

/**
 * How far it is and since when, for the end of a card's line: "20% · 15h",
 * or "4m ago". One that is with the store says its time in the line below.
 */
export function standsSince(r: Release, now: number): string | undefined {
  const since = now - r.updated_at
  if (reaches(r)) {
    const time = span(since)
    const share = percent(r.rollout_fraction)
    return time === 'now' ? share : `${share} · ${time}`
  }
  return whoseMove(r) === 'person' ? ago(since) : undefined
}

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

/** The newer release that took this one's place on its track, if one did. */
export function replacedBy(
  r: Release,
  releases: ReadonlyArray<Release>,
): Release | undefined {
  return r.state === 'complete'
    ? releases
        .filter(
          (other) =>
            other.state === 'complete' &&
            !isReplaced(other) &&
            other.project_id === r.project_id &&
            other.store === r.store &&
            other.track === r.track &&
            other.created_at > r.created_at,
        )
        .toSorted((a, b) => b.created_at - a.created_at)[0]
    : undefined
}

/** The newer version that opens up to the people who have this one now. */
export function nextInLine(
  r: Release,
  releases: ReadonlyArray<Release>,
): Release | undefined {
  return r.state === 'complete'
    ? releases.find(
        (other) =>
          reaches(other) &&
          other.project_id === r.project_id &&
          other.store === r.store &&
          other.track === r.track &&
          other.created_at > r.created_at,
      )
    : undefined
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

/** Whether its share is the share of people who can get it now. */
export const reaches = (r: Release): boolean =>
  isStaged(r) &&
  !isDraft(r) &&
  !(r.state === 'halted' && r.store === 'app_store')

export interface ReleaseLine {
  said: string
  bad: boolean
  /** Where it goes: "Beta". */
  place: string | undefined
  /** The one fact that matters there. */
  fact: string | undefined
  /** The fact is a crash rate at its limit or over it. */
  over: boolean
  /** How many people have it, once some do. */
  share: number | undefined
}

export interface LineAbout {
  /** Where it stands, unless the page around it says so. */
  place?: string
  /** A newer version on the same track is out to everyone. */
  replaced?: boolean
  /** Live while a newer version is on its way to the same people. */
  beside?: boolean
  /** The app's releases are frozen, which holds its schedule. */
  frozen?: boolean
}

/** The one fact a row has room for. */
function factOf(r: Release, now: number, frozen = false): string | undefined {
  if (isStaged(r) && r.store === 'google_play') {
    const crashes = overLimit(r) ? crashLine(r) : undefined
    if (crashes) return `crash rate ${crashes}`
    if (r.state === 'halted') return 'until someone resumes it'
  }
  // Its state already says so.
  if (r.awaiting_approval && isLive(r) && !storeError(r)) return undefined
  return lower(nextStep(r, now, frozen))
}

/** A release as the second line of a row. */
export function releaseLine(
  r: Release,
  now: number,
  about: LineAbout = {},
): ReleaseLine {
  const replaced = about.replaced === true && r.state === 'complete'
  const fact =
    replaced || about.beside ? undefined : factOf(r, now, about.frozen)
  return {
    said: replaced ? 'Replaced' : stateLabel(r, now),
    bad: releaseState(r) === 'bad' && !rolls(r),
    place: about.place,
    fact,
    over: !!fact?.startsWith('crash rate') && overLimit(r),
    share: reaches(r) ? r.rollout_fraction : undefined,
  }
}

/** A sentence that goes on after a dot. Names keep their capital. */
function lower(text: string): string {
  return /^(?:Apple|Google|Oore)/.test(text)
    ? text
    : `${text[0].toLowerCase()}${text.slice(1)}`
}

/** A table's two lines: the store, and the track in it where it has one. */
export function storeLines(r: Pick<Release, 'store' | 'track'>) {
  if (r.store === 'google_play') {
    return { store: 'Google Play', track: trackTitle(r) }
  }
  return {
    store: 'App Store',
    track: r.track === 'app_store' ? undefined : placeOf(r),
  }
}

/** Where a release is, as a list has room for it: "Google Play". */
export function placeOf(r: Pick<Release, 'store' | 'track'>): string {
  if (r.store === 'app_store') return destination(r).replace(' ·', '')
  return r.track === 'production' ? 'Google Play' : trackTitle(r)
}

/** "In review" covers more at Apple than being looked at. */
const APPLE_STANDS = new Map([
  ['IN_REVIEW', 'is in review'],
  ['IN_BETA_REVIEW', 'is in review'],
  ['PENDING_DEVELOPER_RELEASE', 'is approved'],
  ['READY_FOR_REVIEW', 'is not submitted yet'],
  ['PREPARE_FOR_SUBMISSION', 'is not submitted yet'],
])

/** What a release does now, after its version. */
function doing(r: Release, now: number): string {
  const share = percent(r.rollout_fraction)
  if (r.state === 'blocked') return 'is blocked'
  if (isPulled(r)) return 'was pulled from review'
  if (r.state === 'rejected') return 'was rejected'
  if (r.state === 'failed') return 'did not go out'
  if (storeError(r)) return 'needs attention'
  if (isDraft(r)) return 'is a draft'
  if (r.state === 'halted')
    return r.store === 'app_store'
      ? 'was removed from sale'
      : `halted at ${share}`
  if (r.state === 'paused') return `paused at ${share}`
  if (r.state === 'complete') {
    if (isReplaced(r)) return 'was replaced'
    if (hasEnded(r, now)) return 'expired on TestFlight'
    if (!isTesting(r)) return 'is live'
    return r.store === 'app_store'
      ? 'is on TestFlight'
      : `is in ${PLAY_TRACK.get(r.track) ?? r.track}`
  }
  if (r.awaiting_approval) return 'waits for approval'
  if (r.state === 'rolling') return `is with ${share} of users`
  if (r.state === 'approved') {
    if (r.store_status === 'PENDING_APPLE_RELEASE') return 'is scheduled'
    return APPROVED.has(r.store_status ?? '') ? 'is going live' : 'is approved'
  }
  if (r.state !== 'in_review') return `is ${lower(STATE[r.state])}`
  return r.store === 'app_store'
    ? (APPLE_STANDS.get(r.store_status ?? '') ?? 'waits for review')
    : 'is in review'
}

/** A release as a sentence, and what else matters about it. */
export function releaseSays(r: Release, now: number) {
  const crashes = crashLine(r)
  const next =
    r.state === 'halted' && r.store === 'google_play'
      ? overLimit(r)
        ? crashes && `crash rate ${crashes}`
        : 'until someone resumes it'
      : r.state === 'complete'
        ? undefined
        : lower(nextStep(r, now))
  return {
    title: `${r.version_name ?? 'A build'} ${doing(r, now)}`,
    meta: [placeOf(r), next].filter(Boolean).join(' · '),
  }
}

/** The app it belongs to, for its cover, the tab and the way here. */
export const appOf = (
  r: Pick<Release, 'project_id' | 'project_name'>,
): App => ({ id: r.project_id, name: r.project_name ?? 'App' })

/** What a sentence calls it: "FlutterShop 2.4.0". */
export const nameOf = (
  r: Pick<Release, 'project_name' | 'version_code' | 'version_name'>,
): string =>
  [r.project_name, r.version_name ?? versionLabel(r)].filter(Boolean).join(' ')

/** A release's way to everyone, a stop for each step it takes. */
export function stopsOf(r: Release, now: number): Array<Stop> {
  const held =
    r.state === 'halted' || r.state === 'paused' || r.awaiting_approval === true
  const since = held ? '' : span(now - r.updated_at)
  // What was taken off sale was live, and has no share.
  const removed = r.state === 'halted' && r.store === 'app_store'
  if (isStaged(r) && !removed) {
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
            ? stateLabel(r, now)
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
  const names: Array<string> = tests
    ? ['Sent', 'Processed', 'With testers']
    : ['Sent', 'Reviewed', 'Live']
  const at =
    r.state === 'complete'
      ? names.length
      : r.state === 'uploading' || r.state === 'failed'
        ? 0
        : r.state === 'approved' || removed
          ? 2
          : 1
  const bad = releaseState(r) === 'bad'
  const waits = held || isPulled(r)
  return names.map((title, index) =>
    index < at
      ? { title, is: 'done' }
      : index > at
        ? { title, is: 'next' }
        : {
            title,
            is: bad ? 'stop' : waits ? 'held' : 'now',
            note: bad || waits ? stateLabel(r, now) : since,
          },
  )
}

/** Stopped until a person does something about it. */
export const isStopped = (r: Release): boolean =>
  !rolls(r) &&
  (releaseState(r) === 'bad' || r.state === 'paused' || isPulled(r))
