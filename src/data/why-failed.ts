// Why a build failed, as the box at the top of its page says it: what broke,
// what usually mends it, and whether running it again could help.
import type {
  Build,
  BuildFailureHint,
  BuildTestFailure,
  BuildTestResultsResponse,
} from '@oore/client/models'
import { isGoing, ranOver } from './builds'
import {
  leadLine,
  silentCause,
  testLine,
  type LogSpot,
  type StepLog,
} from './steps'
import { leadFirst, saidLines } from './tests'

/** Lines the box quotes at most, a test's name among them. */
const QUOTED = 4

export interface WhyFailed {
  /** What the test or the log said, in its own letters. */
  code: string | undefined
  /** What that means and what usually mends it. */
  means: string | undefined
  /** Whose fault it looks like, and whether a second run may pass. */
  verdict: string | undefined
  /** The line of the log to read first. */
  at: LogSpot | undefined
  /** The same in a few words, for a message to somebody else. */
  brief: string | undefined
}

type Results = Pick<BuildTestResultsResponse, 'failures' | 'summary'>

interface Known {
  build: Build
  steps: ReadonlyArray<StepLog>
  /** Its log is here, so what it does not say was never written. */
  read: boolean
  hint: BuildFailureHint | null | undefined
  /** Nothing while they are asked for; `null` when they did not load. */
  tests: Results | null | undefined
  /** Builds of the pipeline before this one, newest first. */
  earlier: ReadonlyArray<Build>
}

/** Same branch, and the same work: a rehearsal proves nothing about a build. */
function sameLine(build: Build, other: Build): boolean {
  return (
    (other.branch ?? '') === (build.branch ?? '') &&
    (other.workflow ?? '') === (build.workflow ?? '') &&
    (other.rehearsal ?? false) === (build.rehearsal ?? false) &&
    (other.retry_steps?.length ?? 0) === (build.retry_steps?.length ?? 0)
  )
}

const stoppedAt = (build: Build): string | undefined =>
  build.step_results?.find(
    (step) => step.status === 'failed' || step.status === 'timed_out',
  )?.name

/** "1 other failed test is flaky". Nothing when none of the others is. */
function othersFlaky(others: ReadonlyArray<BuildTestFailure>) {
  const count = others.filter((test) => test.flaky).length
  if (count === 0) return undefined
  return count === 1
    ? '1 other failed test is flaky.'
    : `${count} other failed tests are flaky.`
}

/** Did the test pass the last time it ran before this build? */
function isNew(test: BuildTestFailure): boolean {
  const before = test.history.at(-2)
  return before === undefined || before.status !== 'failed'
}

/**
 * Whose fault it looks like, in one sentence, or none where nothing on the
 * page says so.
 */
export function verdictOf({
  build,
  hint,
  tests,
  earlier,
}: Omit<Known, 'read' | 'steps'>): string | undefined {
  const line = earlier.filter((other) => sameLine(build, other))
  const { commit_sha: commit } = build
  const passed = line.find(
    (other) => commit && other.commit_sha === commit && isPassed(other),
  )
  if (passed) {
    return `This commit succeeded as #${passed.build_number}. Likely flaky.`
  }

  const [lead, ...others] = leadFirst(tests?.failures ?? [])
  if (lead?.flaky && tests?.summary?.failed === others.length + 1) {
    return 'Every failed test is flaky. Re-run may pass.'
  }
  const flaky = lead && !lead.flaky ? othersFlaky(others) : undefined
  if (flaky) return isNew(lead) ? `New failure. ${flaky}` : flaky
  if (hint?.category === 'network' || hint?.category === 'disk') {
    return 'Looks like the runner or network.'
  }

  // A build that was called off proves nothing, nor does one that still runs.
  const before = line.find((other) => other.status !== 'canceled')
  if (!before || isGoing(before)) return undefined
  if (before.status === 'failed' || before.status === 'timed_out') {
    const step = stoppedAt(build)
    return step && step === stoppedAt(before)
      ? `Also failed in #${before.build_number}.`
      : undefined
  }
  // Only the one right before it makes this commit the first to fail.
  return isPassed(before) && before === line[0] && commit
    ? `#${before.build_number} succeeded. New in this commit.`
    : undefined
}

const isPassed = (build: Build): boolean => build.status === 'succeeded'

/** A sentence ends as one, whoever wrote it. */
const sentence = (text: string): string =>
  /[.!?]$/.test(text) ? text : `${text}.`

const join = (...parts: ReadonlyArray<string | null | undefined>) =>
  parts.flatMap((part) => (part ? [sentence(part.trim())] : [])).join(' ') ||
  undefined

export function whyFailed(known: Known): WhyFailed {
  const { build, steps, hint, tests } = known
  const lead = leadFirst(tests?.failures ?? [])[0]
  const unread = tests === null ? 'Tests did not load' : undefined
  const over = ranOver(build)
  const line = leadLine(steps, hint)
  const verdict = verdictOf(known)
  if (lead) {
    return {
      code: [lead.name, ...saidLines(lead.message)].slice(0, QUOTED).join('\n'),
      means: join(over),
      verdict,
      at: testLine(steps, lead) ?? line,
      brief: lead.name,
    }
  }
  const silent = hint || !known.read ? undefined : silentCause(steps)
  // The daemon's last resort only says that this line stopped the step.
  const mended = hint && hint.category !== 'other' ? hint : undefined
  const code = silent ? undefined : (line?.text ?? hint?.line)
  return {
    code,
    means: join(over, silent, mended?.cause, mended?.fix, unread),
    verdict,
    at: line,
    brief: mended?.cause.replace(/\.$/, '') ?? over ?? code ?? silent,
  }
}

/** "NativePayments #46 failed at flutter test: Card expires", for a chat. */
export function forColleague(
  app: string,
  build: Pick<Build, 'build_number'>,
  /** "Failed at flutter test". */
  said: string,
  brief: string | undefined,
  address: string,
): string {
  const how = `${said[0].toLowerCase()}${said.slice(1)}`
  return `${app} #${build.build_number} ${how}${brief ? `: ${brief}` : ''}\n${address}`
}
