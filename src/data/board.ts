// How a build goes, in words: the time a running one has left, a line for
// the lists, and the sentences at the top of its page.
import type { Build } from '@oore/client/models'
import type { Ran, StateName } from '../kit'
// The file itself, not the kit's index: this module also runs in tests.
import { took } from '../kit/took'
import { buildName, isGoing, outcome, type Verdict } from './builds'
import { ranFor, typicalRun } from './pace'
import { stepState } from './steps'
import { clockTime, span } from './time'

const SECOND = 1000
/** Less than this left is said as "Almost done". */
const SOON = 30

export interface Left {
  /** 0 to 1. Absent while nobody knows how long such a build takes. */
  share: number | undefined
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
  if (!typical) return { share: undefined, big: span(ran), small: 'so far' }
  const left = typical - ran
  if (left <= 0) {
    return {
      share: 1,
      big: `${span(-left)} over`,
      small: `usually ${span(typical)}`,
    }
  }
  return {
    share: ran / typical,
    big: left < SOON ? 'Almost done' : `${span(left)} left`,
    small: `about ${clockTime(now + left)}`,
  }
}

/** Has a runner begun it? One that was only given out is still starting. */
export const hasBegun = (build: Build): boolean =>
  build.started_at != null && isGoing(build)

function waits(build: Build, now: number): string {
  if (build.status === 'assigned' || build.status === 'running') {
    return 'starting'
  }
  if (build.runner_policy_block_reason) {
    return `blocked for ${span(now - build.queued_at)}`
  }
  if (build.approval?.state === 'pending') return 'waits for approval'
  const waited = span(now - build.queued_at)
  return waited === 'now' ? 'just queued' : `queued for ${waited}`
}

const lower = (text: string) => `${text[0].toLowerCase()}${text.slice(1)}`

export interface BuildLine {
  /** "#147 Android, 4m left". */
  text: string
  /** Only how it goes: "4m left". */
  how: string
  /** How far a running one is, 0 to 1. */
  share: number | undefined
}

/** The second line of a build in a list. */
export function buildLine(
  build: Build,
  known: ReadonlyArray<Build>,
  now: number,
): BuildLine {
  const pipeline = build.context?.pipeline_name
  // A build without a message is named by its pipeline already.
  const name = [
    `#${build.build_number}`,
    pipeline === buildName(build) ? undefined : pipeline,
  ]
    .filter(Boolean)
    .join(' ')
  if (hasBegun(build)) {
    const left = timeLeft(
      build.started_at ?? now,
      typicalRun(build, known),
      now,
    )
    const how =
      left.share === undefined ? `${left.big} so far` : lower(left.big)
    return { text: `${name}, ${how}`, how, share: left.share }
  }
  if (isGoing(build)) {
    const how = waits(build, now)
    return { text: `${name}, ${how}`, how, share: undefined }
  }
  const lasted = ranFor(build)
  const how =
    build.status === 'succeeded'
      ? lasted === undefined
        ? 'passed'
        : `passed in ${span(lasted)}`
      : lower(
          outcome(build, now).bad ?? outcome(build, now).rest.split(' · ')[0],
        )
  return { text: `${name}, ${how}`, how, share: undefined }
}

/** A build's steps with the share of its time each one took. */
export function ran(build: Build): Array<Ran> {
  return (build.step_results ?? []).flatMap((step): Array<Ran> => {
    const state = stepState(step.status)
    return state === 'ok' || state === 'bad' || state === 'run'
      ? [{ state, length: step.duration_ms / SECOND }]
      : []
  })
}

export interface Told {
  state: StateName
  share: number | undefined
  /** "Failed at Rehearse App Store", "Passed in 16m". */
  title: string
  /** The sentence under it. */
  why: string | undefined
  /** "12m, usually 15m". */
  took: string | undefined
}

/**
 * How one build stands, for the top of its page. `said` is its verdict in
 * words, and `cause` what explains it.
 */
export function stands(
  build: Build,
  said: Verdict,
  typical: number | undefined,
  cause: string | undefined,
  now: number,
): Told {
  const usually = typical ? `usually ${span(typical)}` : undefined
  if (hasBegun(build)) {
    const left = timeLeft(build.started_at ?? now, typical, now)
    const known = left.share !== undefined && left.share < 1
    return {
      state: 'run',
      share: left.share,
      title: known ? `Building, ${lower(left.big)}` : 'Building',
      why: known ? `Ready ${left.small}` : undefined,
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
        ? `Passed in ${span(lasted)}`
        : // A flag such as "--release" is never split over two lines.
          said.text.replaceAll('-', '-\u2060'),
    why: cause,
    took: ranTo || undefined,
  }
}
