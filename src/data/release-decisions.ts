// Deciding about a release: what may be done to it now, which of that leads,
// what each act really does to the people who have it, and how far a rollout
// can go. Checked against the daemon's `releases.rs` and
// `app_store_publish.rs`: a sentence here promises nothing they do not do.
import type { Release, ReleaseAction } from '@oore/client/models'
import {
  askedOfStore,
  destination,
  isDraft,
  isPulled,
  nameOf,
  overLimit,
  percent,
  storeError,
  versionLabel,
} from './releases'

/** What the daemon does, and the way to the store's own console. */
export type Offer = ReleaseAction | 'open_store'

/** Actions in the order a person reaches for them. */
const ORDER: Array<ReleaseAction> = [
  'approve',
  'release_now',
  'raise',
  'resume',
  'resubmit',
  'mark_sent_for_review',
  'retry',
  'pause',
  'complete',
  'attach_schedule',
  'detach_schedule',
  'pull_from_review',
  'mark_rejected',
  'halt',
]

/** What may be the page's way forward. The rest stop, undo or only look. */
const LEADS = new Set<ReleaseAction>([
  'approve',
  'release_now',
  'raise',
  'resume',
  'resubmit',
  'mark_sent_for_review',
])

const isApple = (r: Pick<Release, 'store'>) => r.store === 'app_store'

/**
 * The daemon allows by state alone; some of what it allows can only fail.
 * TestFlight has no version to submit again, an App Store version that was
 * taken off sale is put back in App Store Connect alone, and one that Apple
 * already lets out needs no release.
 */
function works(r: Release, action: ReleaseAction): boolean {
  // Asked once already; the answer is on its way.
  if (askedOfStore(r) && action !== 'retry') return false
  if (!isApple(r)) return true
  switch (action) {
    case 'resubmit':
      return r.track === 'app_store' && r.store_status !== 'INVALID_BINARY'
    case 'resume':
      return r.state !== 'halted'
    case 'release_now':
      return !r.store_status?.startsWith('PROCESSING')
    default:
      return true
  }
}

/** It is stopped by something only the store's console can put right. */
const isForStore = (r: Release): boolean =>
  !askedOfStore(r) &&
  (r.state === 'blocked' ||
    (r.state === 'rejected' && !isPulled(r)) ||
    (r.state === 'halted' && isApple(r)) ||
    storeError(r) !== undefined)

/** What stands beside the way forward, never a menu away. */
function besideOf(r: Release): ReadonlyArray<ReleaseAction> {
  switch (r.state) {
    case 'rolling':
    case 'paused':
      return isApple(r) ? ['pause'] : ['halt']
    case 'rejected':
      return ['resubmit']
    case 'blocked':
      return isApple(r) ? ['retry'] : ['mark_sent_for_review']
    case 'in_review':
    case 'processing':
      return ['retry']
    default:
      return []
  }
}

/**
 * What can be done now. The lead moves it on: the store's console where only
 * that can, and never the same build again to a store that refused it.
 */
export function offered(r: Release) {
  const allowed = ORDER.filter(
    (action) => r.allowed_actions.includes(action) && works(r, action),
  )
  const opens = isForStore(r) && r.console_url
  // Apple's own date stands unless someone asks for sooner.
  const waits = r.store_status === 'PENDING_APPLE_RELEASE'
  const lead: Offer | undefined = opens
    ? 'open_store'
    : allowed.find(
        (action) => LEADS.has(action) && !(waits && action === 'release_now'),
      )
  const beside = besideOf(r).find(
    (action) => action !== lead && allowed.includes(action),
  )
  return {
    lead,
    beside,
    rest: allowed.filter((action) => action !== lead && action !== beside),
  }
}

/** What the daemon refuses while an app's releases are frozen. */
const FROZEN = new Set<Offer>([
  'raise',
  'resume',
  'complete',
  'approve',
  'release_now',
  'resubmit',
])

/** Why this cannot be done now, said in place of asking and being refused. */
export const heldBack = (
  offer: Offer,
  freeze: { reason: string } | undefined,
): string | undefined =>
  freeze && FROZEN.has(offer)
    ? `Releases are frozen: ${freeze.reason}`
    : undefined

/**
 * The same for its own page. The way to the store is a long button, so on a
 * phone what stands beside it waits in the menu.
 */
export function pageOffers(r: Release, narrow = false) {
  const { lead, beside, rest } = offered(r)
  return narrow && beside && lead === 'open_store'
    ? { lead, beside: undefined, rest: [beside, ...rest] }
    : { lead, beside, rest }
}

/**
 * The buttons a row has room for: at most two, the way forward last. On a
 * phone it is one, and a rollout keeps the one that stops it.
 */
export function rowOffers(r: Release, narrow = false) {
  const { lead, beside, rest } = offered(r)
  if (narrow && lead && beside === 'halt')
    return r.state === 'rolling'
      ? { buttons: [beside], rest: [lead, ...rest] }
      : { buttons: [lead], rest: [beside, ...rest] }
  const looks = beside === 'retry'
  // The same build again is a second choice, so it waits in the menu.
  const folds = looks || (beside === 'resubmit' && lead === 'open_store')
  return {
    buttons: [folds ? undefined : beside, lead].filter((each) => !!each),
    rest: folds && beside ? [beside, ...rest] : rest,
  }
}

const consoleOf = (r: Pick<Release, 'store'>) =>
  isApple(r) ? 'App Store Connect' : 'Play Console'

const VERBS = {
  open_store: '',
  approve: 'Approve',
  raise: 'Raise',
  resume: 'Resume',
  pause: 'Pause',
  complete: 'Raise to 100%',
  halt: 'Halt',
  retry: 'Check now',
  release_now: 'Release now',
  resubmit: 'Resubmit same build',
  pull_from_review: 'Pull from review',
  mark_sent_for_review: 'Mark as sent',
  mark_rejected: 'Mark rejected',
  attach_schedule: 'Manage rollout with Oore',
  detach_schedule: 'Stop scheduled steps',
} satisfies Record<Offer, string>

/** The next share up: the policy's step, or everyone. */
export const nextShare = (r: Release): number => sharesAhead(r)[0] ?? 1

export function verbOf(r: Release, offer: Offer): string {
  if (offer === 'open_store') return `Open ${consoleOf(r)}`
  if (offer === 'raise') return raiseVerb(nextShare(r))
  if (offer === 'resume' && isDraft(r)) return 'Start rollout'
  if (offer === 'resubmit' && isPulled(r)) return 'Submit for review'
  // It is there already, and only has to be closed.
  if (offer === 'complete' && r.rollout_fraction >= 1) return 'Finish rollout'
  return VERBS[offer]
}

export const raiseVerb = (share: number): string => `Raise to ${percent(share)}`

/** The act with its release in it: "Raise FlutterShop 2.4.0 to 50%". */
export function nameAct(r: Release, offer: Offer): string {
  const name = nameOf(r)
  const share = nextShare(r)
  switch (offer) {
    case 'open_store':
      return `${verbOf(r, offer)} for ${name}`
    case 'raise':
      return `Raise ${name} to ${percent(share)}`
    case 'complete':
      return r.rollout_fraction >= 1
        ? `Finish ${name}`
        : `Raise ${name} to 100%`
    case 'resume':
      return isDraft(r) ? `Start ${name}` : `Resume ${name}`
    case 'release_now':
      return `Release ${name} now`
    case 'resubmit':
      return isPulled(r) ? `Submit ${name} for review` : `Resubmit ${name}`
    case 'pull_from_review':
      return `Pull ${name} from review`
    case 'mark_sent_for_review':
      return `Mark ${name} as sent`
    case 'mark_rejected':
      return `Mark ${name} rejected`
    case 'attach_schedule':
      return `Let Oore roll out ${name}`
    case 'detach_schedule':
      return `Stop the steps of ${name}`
    case 'retry':
      return `Check ${name} now`
    case 'approve':
    case 'pause':
    case 'halt':
      return `${VERBS[offer]} ${name}`
  }
}

// ---- How far a rollout can go.

/** The policy's steps above where it is, and everyone. */
export function sharesAhead(r: Release): Array<number> {
  return [
    ...new Set([
      ...(r.policy.steps ?? []).filter((step) => step > r.rollout_fraction),
      1,
    ]),
  ].toSorted((a, b) => a - b)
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

/** What the schedule does once it stands at `share`: "100% in 24h". */
function stepAfter(r: Release, share: number): string | undefined {
  if (isApple(r) || r.auto_rollout === false) return undefined
  const next = (r.policy.steps ?? []).find((step) => step > share)
  if (next === undefined) return undefined
  const hours = r.policy.interval_hours
  return hours ? `${percent(next)} in ${hours}h` : percent(next)
}

/** What a raise to `share` leads to. After everyone there is no halt. */
export function afterRaise(r: Release, share: number): string {
  if (share >= 1) return `Everyone gets ${short(r)}. You cannot halt it here.`
  const next = stepAfter(r, share)
  return next
    ? `Oore then raises it to ${next}.`
    : `It stays at ${percent(share)} until someone raises it.`
}

// ---- What each act does, said before it is done.

const short = (r: Release) => r.version_name ?? versionLabel(r)

/** "Crash rate 0.4%, limit 2%." or that nobody knows it. */
function crashSays(r: Release): string | undefined {
  if (isApple(r)) return undefined
  if (r.crash_rate == null) return 'No crash data yet.'
  const limit = r.crash_rate_threshold
  return limit
    ? `Crash rate ${percent(r.crash_rate)}, limit ${percent(limit)}.`
    : `Crash rate ${percent(r.crash_rate)}.`
}

/** Oore halts what it rolls out, whether or not it also raises it. */
const haltsAt = (r: Release): string | undefined =>
  !isApple(r) && r.crash_rate_threshold
    ? `at ${percent(r.crash_rate_threshold)} crashes`
    : undefined

function resumes(r: Release): string {
  const share = percent(r.rollout_fraction)
  if (isDraft(r)) {
    const first = r.policy.steps?.[0] ?? 1
    return first >= 1
      ? `Everyone gets ${short(r)}. You cannot halt it here.`
      : `${percent(first)} of users can get ${short(r)}.`
  }
  if (isApple(r)) return `Apple goes on with its daily steps from ${share}.`
  const next = stepAfter(r, r.rollout_fraction)
  return [
    next ? `It goes on at ${share}, then ${next}.` : `It goes on at ${share}.`,
    overLimit(r) &&
      `Oore halts it again if crashes stay at ${percent(r.crash_rate_threshold ?? 0)} or more.`,
  ]
    .filter(Boolean)
    .join(' ')
}

function pauses(r: Release): string {
  const share = percent(r.rollout_fraction)
  return isApple(r)
    ? `Automatic updates stop at ${share}. People can still update by hand.`
    : `It stays open to ${share} of users. Halt stops new installs.`
}

function approves(r: Release): string {
  const share = percent(r.rollout_fraction)
  if (r.state === 'uploading')
    return `It goes on to ${destination(r).replace(' · ', ' ')}.`
  if (r.state === 'paused' || r.state === 'halted')
    return 'It stays as it is until someone resumes it.'
  if (r.state !== 'rolling') return 'It goes on without asking again.'
  const next = stepAfter(r, r.rollout_fraction)
  if (!next) return `It stays at ${share} until someone raises it.`
  // Nothing is out yet, so the first step comes at the next round.
  return r.rollout_fraction === 0
    ? `Oore starts it at ${next.split(' ')[0]} right away.`
    : `It stays at ${share}, then goes to ${next}.`
}

function attaches(r: Release): string {
  const next = stepAfter({ ...r, auto_rollout: true }, r.rollout_fraction)
  const halts = haltsAt(r)
  return [
    next ? `Oore raises it to ${next}.` : 'No step is left to take.',
    halts ? `It halts it ${halts}.` : 'No crash limit is set.',
  ].join(' ')
}

function detaches(r: Release): string {
  const halts = haltsAt(r)
  return [
    `It stays at ${percent(r.rollout_fraction)} until someone raises it.`,
    halts && `Oore still halts it ${halts}.`,
  ]
    .filter(Boolean)
    .join(' ')
}

function marksSent(r: Release): string {
  const then =
    r.rollout_fraction >= 1
      ? 'live'
      : r.rollout_fraction === 0
        ? 'a draft'
        : `rolling out at ${percent(r.rollout_fraction)}`
  return `Only once you sent it in Play Console. Oore then shows it as ${then}.`
}

export interface Question {
  title: string
  consequence: string
  verb: string
  /** It takes something from people that asking again does not give back. */
  danger?: boolean
}

/**
 * What is asked first. A raise asks for a number, and a check asks nothing.
 * One version often stands on two tracks, so it says which of them this is.
 */
export function questionOf(
  r: Release,
  action: ReleaseAction,
): Question | undefined {
  const asked = questionAbout(r, action)
  return (
    asked && {
      ...asked,
      consequence: `${destination(r)}. ${asked.consequence}`,
    }
  )
}

function questionAbout(
  r: Release,
  action: ReleaseAction,
): Question | undefined {
  const name = nameOf(r)
  const verb = verbOf(r, action)
  switch (action) {
    case 'raise':
    case 'retry':
      return undefined
    case 'halt':
      return {
        title: `Halt ${name}?`,
        consequence: [
          `${shareSentence(r)} People who have it keep it. Nobody new gets it.`,
          crashSays(r),
        ]
          .filter(Boolean)
          .join(' '),
        verb,
        danger: true,
      }
    case 'pause':
      return { title: `Pause ${name}?`, consequence: pauses(r), verb }
    case 'resume':
      return {
        title: isDraft(r) ? `Start ${name}?` : `Resume ${name}?`,
        consequence: resumes(r),
        verb,
      }
    case 'complete':
      return {
        title: `${nameAct(r, action)}?`,
        consequence: [
          `It is at ${percent(r.rollout_fraction)} now.`,
          crashSays(r),
          'You cannot halt it here afterwards.',
        ]
          .filter(Boolean)
          .join(' '),
        verb,
      }
    case 'approve':
      return { title: `Approve ${name}?`, consequence: approves(r), verb }
    case 'release_now':
      return {
        title: `Release ${name} now?`,
        consequence:
          'It goes live once Apple has processed it. You cannot halt it here.',
        verb,
      }
    case 'resubmit':
      return {
        title: isPulled(r) ? `Submit ${name} for review?` : `Resubmit ${name}?`,
        consequence: `${versionLabel(r)} goes back unchanged. New code needs a new build.`,
        verb,
      }
    case 'pull_from_review':
      return {
        title: `Pull ${name} from review?`,
        consequence:
          r.state === 'approved'
            ? 'It loses its approval. Submitting it again starts a new review.'
            : 'It leaves the queue. Submitting it again starts a new review.',
        verb,
      }
    case 'mark_sent_for_review':
      return {
        title: `Did you send ${name} for review?`,
        consequence: marksSent(r),
        verb,
      }
    case 'mark_rejected':
      return {
        title: `Did Google reject ${name}?`,
        consequence: 'Oore stops following it. You cannot undo this here.',
        verb,
        danger: true,
      }
    case 'attach_schedule':
      return {
        title: `Let Oore roll out ${name}?`,
        consequence: attaches(r),
        verb,
      }
    case 'detach_schedule':
      return {
        title: `Stop the steps of ${name}?`,
        consequence: detaches(r),
        verb,
      }
  }
}

const shareSentence = (r: Release) =>
  `It is open to ${percent(r.rollout_fraction)} of users.`

const DONE = {
  approve: 'approved',
  raise: 'raised',
  resume: 'resumed',
  pause: 'paused',
  complete: 'is going to 100%',
  halt: 'halted',
  release_now: 'goes live once Apple processed it',
  resubmit: 'submitted for review',
  pull_from_review: 'taken out of review',
  mark_sent_for_review: 'marked as sent',
  mark_rejected: 'marked rejected',
  attach_schedule: 'is rolled out by Oore now',
  detach_schedule: 'stays where it is',
} satisfies Record<Exclude<ReleaseAction, 'retry'>, string>

/** The line at the foot of the window once it is done: it names the thing. */
export function doneSays(
  r: Release,
  action: ReleaseAction,
  share?: number,
): string {
  if (action === 'retry') return `Asking ${consoleOf(r)} about ${nameOf(r)}`
  if (action === 'raise' && share !== undefined)
    return `${nameOf(r)} is going to ${percent(share)}`
  if (action === 'complete' && r.rollout_fraction >= 1)
    return `${nameOf(r)} is live`
  if (action === 'resume' && isDraft(r)) return `${nameOf(r)} started`
  return `${nameOf(r)} ${DONE[action]}`
}

export const failedSays = (r: Release, action: ReleaseAction): string => {
  const act = nameAct(r, action)
  return `Could not ${act[0].toLowerCase()}${act.slice(1)}`
}
