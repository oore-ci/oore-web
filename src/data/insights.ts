// The slower look: how builds went over a period, what got worse, and what
// the stores measure. Numbers in words, each with the period before it
// where that helps.
import type {
  BuildInsightsResponse,
  BuildOutcomeTotals,
  FailingPipelineInsights,
  ProjectBuildInsights,
  SlowerStep,
} from '@oore/client/models'
import type { Stat } from '../kit'
import { took } from '../kit/took'

export const PERIODS = [7, 30, 90] as const
export type Period = (typeof PERIODS)[number]

export function periodTitle(days: Period): string {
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

/** The period in four numbers. A number nothing was measured for is left out. */
export function healthFigures(insights: BuildInsightsResponse): Array<Stat> {
  const { totals, previous_totals: before, duration } = insights
  const wait = seconds(insights.queue_wait.p50_seconds)
  const median = seconds(duration.p50_seconds)
  const slowest = seconds(duration.p90_seconds)
  const rate = passed(totals)
  const figures: Array<Stat | undefined> = [
    rate
      ? {
          title: 'Success rate',
          value: rate,
          note: `${totals.succeeded} of ${totals.finished} succeeded`,
          turn: turn(
            apart(share(totals), share(before)),
            (size) => `${size} pts`,
            'up',
          ),
        }
      : undefined,
    {
      title: 'Finished',
      value: String(totals.finished),
      note: `${totals.failed} failed · ${totals.canceled} canceled`,
      turn: turn(apart(totals.finished, before.finished), String),
    },
    median
      ? {
          title: 'Median build time',
          value: median,
          note: slowest && `9 of 10 under ${slowest}`,
          turn: turn(
            apart(duration.p50_seconds, insights.previous_duration.p50_seconds),
            (size) => took(size * 1000),
            'down',
          ),
        }
      : undefined,
    wait
      ? {
          title: 'Median wait',
          value: wait,
          note: `${insights.queue.running} running · ${insights.queue.waiting} waiting`,
        }
      : undefined,
  ]
  return figures.filter((figure) => figure !== undefined)
}

/** "143 builds · 12 failed": the period's strip in a sentence. */
export function failedLine(insights: BuildInsightsResponse): string {
  const { finished, failed } = insights.totals
  const line = `${finished} ${finished === 1 ? 'build' : 'builds'}`
  return failed ? `${line} · ${failed} failed` : line
}

/** Apps with the most builds first. */
export function busiest(
  projects: ReadonlyArray<ProjectBuildInsights>,
): Array<ProjectBuildInsights> {
  return projects.toSorted(
    (one, other) => other.totals.finished - one.totals.finished,
  )
}

export function typical(project: ProjectBuildInsights): string {
  return seconds(project.duration.p50_seconds) ?? ''
}

/** "74 · 9 failed". */
export function buildsLine(totals: BuildOutcomeTotals): string {
  return totals.failed
    ? `${totals.finished} · ${totals.failed} failed`
    : String(totals.finished)
}

/** "4 of 12 failed · 3 in a row". */
export function failingLine(pipeline: FailingPipelineInsights): string {
  const share = `${pipeline.failures} of ${pipeline.finished} failed`
  return pipeline.current_streak > 1
    ? `${share} · ${pipeline.current_streak} in a row`
    : share
}

/** "2m 10s, was 1m 30s". */
export function slowerLine(step: SlowerStep): string {
  return `${took(step.after_seconds * 1000)}, was ${took(step.before_seconds * 1000)}`
}
