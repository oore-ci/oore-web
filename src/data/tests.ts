// What a build's tests said: one line for the page, one row per failure.
import type {
  BuildTestFailure,
  BuildTestResultsResponse,
  BuildTestSummary,
} from '@oore/client/models'

export interface TestsLine {
  failed: boolean
  text: string
}

/** "47 passed", or "2 of 47 failed". Nothing when no test ran. */
export function testsLine(
  summary: BuildTestSummary | null | undefined,
): TestsLine | undefined {
  if (!summary || summary.total === 0) return undefined
  return summary.failed > 0
    ? { failed: true, text: `${summary.failed} of ${summary.total} failed` }
    : { failed: false, text: `${summary.passed} passed` }
}

export interface FailedTest {
  id: string
  name: string
  /** The file the test lives in. */
  file: string
  /** The step that ran it. */
  step: string
  /** What the test said when it failed, a line for each of its own. */
  said: string | undefined
  /** Where in the code it failed, a call on each line. */
  trace: string | undefined
  /** Where it ran and how often it fails. */
  aside: string | undefined
}

/** "Flaky · failed 3 of last 5", from the builds that ran this test. */
function record(failure: BuildTestFailure): string | undefined {
  const runs = failure.history.length
  if (runs < 2) return failure.flaky ? 'Flaky' : undefined
  const count = `ailed ${timesFailed(failure)} of last ${runs}`
  return failure.flaky ? `Flaky · f${count}` : `F${count}`
}

const timesFailed = (failure: BuildTestFailure): number =>
  failure.history.filter((run) => run.status === 'failed').length

/**
 * The failures with the one to read first at the top: what is not flaky, then
 * what failed least often before, then as the daemon ordered them.
 */
export function leadFirst(
  failures: ReadonlyArray<BuildTestFailure>,
): Array<BuildTestFailure> {
  return failures.toSorted(
    (a, b) =>
      Number(a.flaky) - Number(b.flaky) || timesFailed(a) - timesFailed(b),
  )
}

/**
 * What a test said, a line at a time. A matcher writes an enum as
 * `Status:<Status.done>`, which says it twice.
 */
export function saidLines(message: string | null | undefined): Array<string> {
  return (message ?? '')
    .replaceAll(/\b(\w+):<(\1\.\w+)>/g, '$2')
    .split('\n')
    .map((line) => line.trimEnd())
    .filter(Boolean)
}

/** The failed tests the daemon kept, the one to read first at the top. */
export function failedTests(
  results: Pick<BuildTestResultsResponse, 'failures' | 'steps'> | undefined,
): Array<FailedTest> {
  const steps = results?.steps ?? []
  // Where a test ran only tells something when tests ran in several places.
  const several = steps.length > 1 || steps.some((step) => step.device)
  return leadFirst(results?.failures ?? []).map((failure) => {
    const step = steps.find((candidate) => candidate.step === failure.step)
    const where = several ? (step?.device ?? step?.step) : undefined
    return {
      id: [failure.step, failure.suite, failure.name].join('\u001f'),
      name: failure.name,
      file: failure.suite,
      step: failure.step,
      said: saidLines(failure.message).join('\n') || undefined,
      trace: failure.stack_trace?.trim() || undefined,
      aside: [where, record(failure)].filter(Boolean).join(' · ') || undefined,
    }
  })
}

/** "3 more in the log", when the daemon kept fewer failures than it counted. */
export function unlisted(
  results: Pick<BuildTestResultsResponse, 'failures' | 'summary'> | undefined,
): string | undefined {
  const more = (results?.summary?.failed ?? 0) - (results?.failures.length ?? 0)
  return more > 0 ? `${more} more in the log` : undefined
}
