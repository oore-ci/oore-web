// The slower look: how builds went over a period, what got worse, and what
// the stores measure. Numbers in words, each with the period before it
// where that helps.
import type {
  BuildInsightsResponse,
  BuildOutcomeTotals,
  FailingPipelineInsights,
  FlakyTest,
  ProjectBuildInsights,
  SlowerStep,
} from '@oore/client/models'
import type { Stat } from '../kit'
import { took } from '../kit/took'
import { dateName } from './time'

const DAY = 86_400

export const PERIODS = [7, 30, 90] as const
export type Period = (typeof PERIODS)[number]

export function periodTitle(days: number): string {
  return `Last ${days} days`
}

/** The share of finished builds that passed: "91%". */
export function passed(totals: BuildOutcomeTotals): string | undefined {
  return totals.success_rate === null || totals.success_rate === undefined
    ? undefined
    : `${Math.round(totals.success_rate * 100)}%`
}

function seconds(value: number | null | undefined): string | undefined {
  return value === null || value === undefined ? undefined : took(value * 1000)
}

/** How far a number moved since the period before, or nothing if it did not. */
function turn(
  by: number | undefined,
  said: (size: number) => string,
  good?: 'up' | 'down',
): Stat['turn'] {
  if (by === undefined || by === 0) return undefined
  const text = `${by > 0 ? '+' : '−'}${said(Math.abs(by))}`
  if (!good) return { is: 'none', text }
  return { is: by > 0 === (good === 'up') ? 'ok' : 'bad', text }
}

function apart(now?: number | null, before?: number | null) {
  return now === null ||
    now === undefined ||
    before === null ||
    before === undefined
    ? undefined
    : Math.round(now - before)
}

const share = (totals: BuildOutcomeTotals) =>
  totals.success_rate === null || totals.success_rate === undefined
    ? undefined
    : Math.round(totals.success_rate * 100)

/** Under this many builds, one of them moves a share too far to compare. */
const ENOUGH = 10

/** Builds that ran to a verdict: a canceled one says nothing of success. */
const judged = (totals: BuildOutcomeTotals) =>
  totals.succeeded + failures(totals)

/** A build that ran out of time did not succeed either. */
const failures = (totals: BuildOutcomeTotals) =>
  totals.failed + totals.timed_out

/** The period in four numbers. A number nothing was measured for is left out. */
export function healthFigures(insights: BuildInsightsResponse): Array<Stat> {
  const { totals, previous_totals: before, duration } = insights
  const wait = seconds(insights.queue_wait.p50_seconds)
  const longest = seconds(insights.queue_wait.p90_seconds)
  const median = seconds(duration.p50_seconds)
  const slowest = seconds(duration.p90_seconds)
  const rate = passed(totals)
  const compared = judged(totals) >= ENOUGH && judged(before) >= ENOUGH
  const timed =
    duration.samples >= ENOUGH && insights.previous_duration.samples >= ENOUGH
  const figures: Array<Stat | undefined> = [
    rate
      ? {
          title: 'Success rate',
          value: rate,
          note: `${totals.succeeded} of ${judged(totals)} succeeded`,
          turn: compared
            ? turn(
                apart(share(totals), share(before)),
                (size) => (size === 1 ? '1 pt' : `${size} pts`),
                'up',
              )
            : undefined,
        }
      : undefined,
    {
      title: 'Finished',
      value: String(totals.finished),
      note: `${failures(totals)} failed · ${totals.canceled + totals.expired} canceled`,
      turn:
        totals.finished >= ENOUGH && before.finished >= ENOUGH
          ? turn(apart(totals.finished, before.finished), String)
          : undefined,
    },
    median
      ? {
          title: 'Median build time',
          value: median,
          note: slowest && `9 of 10 under ${slowest}`,
          turn: timed
            ? turn(
                apart(
                  duration.p50_seconds,
                  insights.previous_duration.p50_seconds,
                ),
                (size) => took(size * 1000),
                'down',
              )
            : undefined,
        }
      : undefined,
    wait
      ? {
          title: 'Median wait',
          value: wait,
          note: longest && `9 of 10 under ${longest}`,
        }
      : undefined,
  ]
  return figures.filter((figure) => figure !== undefined)
}

/** "143 builds · 12 failed": the period's strip in a sentence. */
export function failedLine(insights: BuildInsightsResponse): string {
  const { finished } = insights.totals
  const failed = failures(insights.totals)
  const line = `${finished} ${finished === 1 ? 'build' : 'builds'}`
  return failed ? `${line} · ${failed} failed` : line
}

/**
 * "159 builds · 84% succeeded · 17 Dec to 23 Dec". The days are known before
 * the builds are, so the line holds its place while they are counted.
 */
export function periodLine(
  insights: BuildInsightsResponse | undefined,
  days: Period,
  now: number,
): string {
  const { finished } = insights?.totals ?? {}
  const rate = insights && passed(insights.totals)
  return [
    finished !== undefined &&
      `${finished} ${finished === 1 ? 'build' : 'builds'}`,
    rate && `${rate} succeeded`,
    `${dateName(now - (days - 1) * DAY)} to ${dateName(now)}`,
  ]
    .filter(Boolean)
    .join(' · ')
}

/** Apps with the most builds first. */
export function busiest(
  projects: ReadonlyArray<ProjectBuildInsights>,
): Array<ProjectBuildInsights> {
  return projects.toSorted(
    (one, other) => other.totals.finished - one.totals.finished,
  )
}

/** The daemon names no more apps than this, and no more pipelines. */
const MOST_APPS = 50
const MOST_FAILING = 5

export const isCut = (projects: ReadonlyArray<ProjectBuildInsights>) =>
  projects.length >= MOST_APPS

/** Pipelines come longest failing first, and the list may stop short. */
export const worstLine = (failing: ReadonlyArray<FailingPipelineInsights>) =>
  failing.length >= MOST_FAILING ? `${failing.length} worst` : undefined

export function typical(project: ProjectBuildInsights): string {
  return seconds(project.duration.p50_seconds) ?? ''
}

/** "74 · 9 failed". */
export function buildsLine(totals: BuildOutcomeTotals): string {
  const failed = failures(totals)
  return failed
    ? `${totals.finished} · ${failed} failed`
    : String(totals.finished)
}

/** "4 of 12 failed · 3 in a row". */
export function failingLine(pipeline: FailingPipelineInsights): string {
  const share = `${pipeline.failures} of ${pipeline.finished} failed`
  return pipeline.current_streak > 1
    ? `${share} · ${pipeline.current_streak} in a row`
    : share
}

/** Steps with enough builds behind both halves of the period. */
export const slowerSteps = (steps: ReadonlyArray<SlowerStep>) =>
  steps.filter((step) => step.builds >= ENOUGH)

/** "Failed, then passed, 3 times": on the same commit, which is what flaky is. */
export function flakyLine(test: Pick<FlakyTest, 'occurrences'>): string {
  return test.occurrences === 1
    ? 'Failed, then passed'
    : `Failed, then passed, ${test.occurrences} times`
}

/** "2m 10s, was 1m 30s". */
export function slowerLine(step: SlowerStep): string {
  return `${took(step.after_seconds * 1000)}, was ${took(step.before_seconds * 1000)}`
}
