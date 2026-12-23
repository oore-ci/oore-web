// How long a build usually takes, and so how long this one has left. The
// estimate is the middle one of the pipeline's recent builds that passed.
import type { Build } from '@oore/client/models'
import { isGoing } from './builds'
import { span } from './time'

export function median(values: ReadonlyArray<number>): number | undefined {
  if (values.length === 0) return undefined
  const sorted = values.toSorted((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

/** Seconds a build ran for, when it ran to an end. */
export function ranFor(build: Build): number | undefined {
  return build.started_at && build.finished_at
    ? Math.max(0, build.finished_at - build.started_at)
    : undefined
}

/** Same pipeline and workflow, both real or both rehearsed, both whole. */
function alike(build: Build, other: Build): boolean {
  return (
    other.status === 'succeeded' &&
    other.pipeline_id === build.pipeline_id &&
    (other.workflow ?? '') === (build.workflow ?? '') &&
    (other.rehearsal ?? false) === (build.rehearsal ?? false) &&
    // A build that only repeats an upload is done in a minute.
    (other.retry_steps?.length ?? 0) === (build.retry_steps?.length ?? 0)
  )
}

/**
 * The usual run of builds like this one: same pipeline, same workflow. A
 * workflow that has not passed yet has no usual run to go by.
 */
export function typicalRun(
  build: Build,
  builds: ReadonlyArray<Build>,
): number | undefined {
  return median(
    builds.flatMap((other) => {
      if (!alike(build, other)) return []
      const ran = ranFor(other)
      return ran ? [ran] : []
    }),
  )
}

export interface Pace {
  /** "about 4m left", or "over its usual 8m". */
  text: string
  /** The same for the browser's tab: "4m left", "2m over". */
  short: string
}

/** Where a running build is in its usual run. */
export function pace(
  build: Build,
  typical: number | undefined,
  nowSeconds: number,
): Pace | undefined {
  if (!build.started_at || !isGoing(build) || !typical) return undefined
  const ran = Math.max(0, nowSeconds - build.started_at)
  if (ran >= typical) {
    return {
      text: `over its usual ${span(typical)}`,
      short: `${span(Math.max(5, ran - typical))} over`,
    }
  }
  const short = `${span(Math.max(5, typical - ran))} left`
  return { text: `about ${short}`, short }
}

export interface UsualStep {
  name: string
  /** Milliseconds. */
  duration: number
}

/** The steps this pipeline usually runs and for how long, in order. */
export function usualSteps(
  build: Build,
  builds: ReadonlyArray<Build>,
): Array<UsualStep> {
  const runs = builds.filter(
    (other) => alike(build, other) && other.step_results?.length,
  )
  return (runs[0]?.step_results ?? []).map((step) => ({
    name: step.name,
    duration:
      median(
        runs.flatMap(
          (other) =>
            other.step_results?.find((each) => each.name === step.name)
              ?.duration_ms ?? [],
        ),
      ) ?? step.duration_ms,
  }))
}
