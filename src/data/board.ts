// How a build goes, in words: the time a running one has left, and the
// sentences at the top of its page.
import type { Build } from '@oore/client/models'
import type { StateName } from '../kit'
// The file itself, not the kit's index: this module also runs in tests.
import { took } from '../kit/took'
import { isGoing, type Verdict } from './builds'
import { ranFor } from './pace'
import { clockTime, lasting, span } from './time'

const SECOND = 1000
/** Less than this left is said as "Almost done". */
const SOON = 30
/** A line that is full says that it is done, and this one is not. */
const MOST = 0.95
/** Seconds too few to be counted. */
const FEW = 5
const ALMOST = 'Almost done'

export interface Left {
  /** 0 to 1, never full. Absent while nobody knows how long it takes. */
  share: number | undefined
  /** It runs longer than such a build usually does. */
  over?: boolean
  /** "5m left", or how long it has run. */
  big: string
  /** "about 14:37". */
  small: string | undefined
}

/** How far a running build is, against what builds like it usually take. */
export function timeLeft(
  startedAt: number,
  typical: number | undefined,
  now: number,
): Left {
  const ran = Math.max(0, now - startedAt)
  if (!typical) {
    return ran < FEW
      ? { share: undefined, big: 'Just started', small: undefined }
      : { share: undefined, big: span(ran), small: 'so far' }
  }
  const left = typical - ran
  if (left <= -FEW) {
    return {
      share: MOST,
      over: true,
      big: `${span(-left)} over`,
      small: `usually ${lasting(typical)}`,
    }
  }
  return {
    share: Math.min(MOST, ran / typical),
    big: left < SOON ? ALMOST : `${span(left)} left`,
    small: `about ${clockTime(now + Math.max(0, left))}`,
  }
}

/** Has a runner begun it? One that was only given out is still starting. */
export const hasBegun = (build: Build): boolean =>
  build.started_at != null && isGoing(build)

/** Where a running build is: its step, and which one of how many that is. */
export interface AtStep {
  title: string
  number: number
  /** Known once builds like it have shown how many there usually are. */
  of: number | undefined
}

/** The step that runs, among the steps drawn for the build. */
export function atStep(
  drawn: ReadonlyArray<{ title: string; state: StateName }>,
  usual: ReadonlyArray<unknown>,
): AtStep | undefined {
  const index = drawn.findIndex((step) => step.state === 'run')
  const step = drawn[index]
  return (
    step && {
      title: step.title,
      number: index + 1,
      of: usual.length > 0 ? drawn.length : undefined,
    }
  )
}

/** "Build, step 5 of 7". */
function stepLine(at: AtStep | undefined): string {
  if (!at) return 'Building'
  return at.of === undefined
    ? `${at.title}, step ${at.number}`
    : `${at.title}, step ${at.number} of ${at.of}`
}

/** "About 5m left, ready at 16:45", or "2m over, usually 8m". */
function leftLine(left: Left, typical: number | undefined, end: number) {
  if (!typical) return [left.big, left.small].filter(Boolean).join(' ')
  if (left.over) return `${left.big}, ${left.small}`
  return left.big === ALMOST
    ? left.big
    : `About ${left.big}, ready at ${clockTime(end)}`
}

export interface Told {
  state: StateName
  share: number | undefined
  /** "Failed at Rehearse App Store", "Succeeded in 16m". */
  title: string
  /** The sentence under it. */
  why: string | undefined
  /** "12m, usually 15m". */
  took: string | undefined
}

/** A flag such as "--release" is never split over two lines. */
const flagged = (text: string) => text.replaceAll('-', '-\u2060')

/**
 * How one build stands, for the top of its page. `said` is its verdict in
 * words, `cause` what explains it, and `at` the step a running one is in.
 */
export function stands(
  build: Build,
  said: Verdict,
  typical: number | undefined,
  cause: string | undefined,
  now: number,
  at?: AtStep,
): Told {
  const usually = typical ? `usually ${lasting(typical)}` : undefined
  if (hasBegun(build)) {
    const from = build.started_at ?? now
    const left = timeLeft(from, typical, now)
    return {
      state: 'run',
      share: left.share,
      title: flagged(stepLine(at)),
      why: leftLine(left, typical, from + (typical ?? 0)),
      took: [`${span(now - (build.started_at ?? now))} so far`, usually]
        .filter(Boolean)
        .join(', '),
    }
  }
  if (isGoing(build)) {
    return {
      state: said.is,
      share: undefined,
      title: said.text,
      why:
        said.is === 'need'
          ? `Asked ${span(now - (build.approval?.requested_at ?? build.queued_at))} ago`
          : said.meta,
      took: usually,
    }
  }
  const lasted = ranFor(build)
  const ranTo = [
    lasted === undefined ? undefined : took(lasted * SECOND),
    usually,
  ]
    .filter(Boolean)
    .join(', ')
  return {
    state: said.is,
    share: undefined,
    title:
      build.status === 'succeeded' && lasted !== undefined
        ? `Succeeded in ${lasting(lasted)}`
        : flagged(said.text),
    why: cause,
    took: ranTo || undefined,
  }
}
