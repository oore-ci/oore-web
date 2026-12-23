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

/** "was 88%", when the period before said something else. */
function was(now: string | undefined, before: string | undefined) {
  return before && before !== now ? `was ${before}` : undefined
}

export interface Figure {
  title: string
  big: string
  /** The period before. */
  small: string | undefined
}

/** The period in four numbers. A number nothing was measured for is left out. */
export function healthFigures(insights: BuildInsightsResponse): Array<Figure> {
  const { totals, previous_totals: before } = insights
  const typicalNow = seconds(insights.duration.p50_seconds)
  const figures = [
    {
      title: 'Passed',
      big: passed(totals),
      small: was(passed(totals), passed(before)),
    },
    {
      title: 'Builds',
      big: String(totals.finished),
      small: was(String(totals.finished), String(before.finished)),
    },
    {
      title: 'Typical',
      big: typicalNow,
      small: was(typicalNow, seconds(insights.previous_duration.p50_seconds)),
    },
    {
      title: 'Wait',
      big: seconds(insights.queue_wait.p50_seconds),
      small: undefined,
    },
  ]
  return figures.flatMap((figure) =>
    figure.big ? [{ ...figure, big: figure.big }] : [],
  )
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
