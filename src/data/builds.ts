import type {
  Build,
  BuildRetention,
  BuildQueueEstimate,
  BuildQueueSnapshot,
  BuildStatus,
  ListRunnersResponse,
  RunnerPolicyBlockReason,
} from '@oore/client/models'
import type { App, StateName } from '../kit'
// The file itself, not the kit's index: this module also runs in tests,
// where nothing draws.
import { took } from '../kit/took'
import { stepTitle, type StepLog } from './steps'
import { ago, moment, span } from './time'

/** How a build's status reads as the one state glyph. */
export function buildState(status: BuildStatus): StateName {
  switch (status) {
    case 'succeeded':
      return 'ok'
    case 'running':
    case 'assigned':
      return 'run'
    case 'queued':
    case 'scheduled':
      return 'wait'
    case 'failed':
    case 'timed_out':
      return 'bad'
    // Its files were cleaned up. How it had ended is not known any more.
    case 'expired':
    case 'canceled':
      return 'skip'
  }
}

function isRunning(build: Build): boolean {
  return build.status === 'running' || build.status === 'assigned'
}

/** Can this build still change: is it waiting or running? */
export function isGoing(build: Build): boolean {
  return (
    isRunning(build) ||
    build.status === 'queued' ||
    build.status === 'scheduled'
  )
}

/**
 * Builds that are moving: running ones first, then the queue in the order it
 * will run. A blocked build is not moving; it is listed under "Needs you".
 */
export function inProgress(builds: ReadonlyArray<Build>): Array<Build> {
  return movingFirst(
    builds.filter((build) => !build.runner_policy_block_reason),
  )
}

/** "Running 3m", "Queued 1m", "Waiting for approval 4m". */
export function progress(build: Build, nowSeconds: number): string {
  if (isRunning(build)) {
    return `Running ${span(nowSeconds - (build.started_at ?? build.queued_at))}`
  }
  if (build.approval?.state === 'pending') {
    return `Waiting for approval ${span(nowSeconds - build.approval.requested_at)}`
  }
  return `Queued ${span(nowSeconds - build.queued_at)}`
}

/** What a build changes, in the words its author gave it. */
export const buildName = (build: Build): string =>
  build.commit_title ?? build.context?.pipeline_name ?? build.trigger_type

/** The same with its number: "#147 Cache product images offline". */
export const buildTitle = (build: Build): string =>
  `#${build.build_number} ${buildName(build)}`

/**
 * The line under a list of builds: what the instance is doing right now.
 * Parts with nothing to say are left out, and so is the whole line.
 */
export function workload(
  queue: BuildQueueSnapshot | undefined,
  runners: ListRunnersResponse | undefined,
  rolling = 0,
  /** What the Approvals link counts, so the two never differ. */
  approvals = 0,
): string | undefined {
  const parts = [
    queue?.running ? `${queue.running} building` : '',
    queue?.waiting ? `${queue.waiting} waiting` : '',
    approvals ? `${approvals} for approval` : '',
    rolling ? `${rolling} rolling out` : '',
    runners?.total
      ? `${runners.online_total} of ${runners.total} ${runners.total === 1 ? 'runner' : 'runners'} online`
      : '',
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(' · ') : undefined
}

export const BLOCK_REASON = {
  instance_paused: 'Direct runner paused',
  repository_unavailable: 'Source unavailable',
} satisfies Record<RunnerPolicyBlockReason, string>

export interface Verdict {
  is: StateName
  text: string
  meta: string | undefined
}

const SECOND = 1000

function ahead(queue: BuildQueueEstimate): string {
  const place =
    queue.ahead === 0
      ? 'Next to run'
      : `Behind ${queue.ahead} ${queue.ahead === 1 ? 'build' : 'builds'}`
  return queue.estimated_wait_seconds
    ? `${place} · about ${span(queue.estimated_wait_seconds)}`
    : place
}

/**
 * The one line under a build's title: where it stands and for how long.
 * `steps` names the step it is in, or the one it stopped at.
 */
export function verdict(
  build: Build,
  steps: ReadonlyArray<StepLog>,
  queue: BuildQueueEstimate | null | undefined,
  nowSeconds: number,
): Verdict {
  const is = buildState(build.status)
  const when = ago(nowSeconds - (build.finished_at ?? build.updated_at))
  const ran =
    build.started_at && build.finished_at
      ? took((build.finished_at - build.started_at) * SECOND)
      : undefined
  const stoppedAt = steps.find(
    (step) => step.status === 'failed' || step.status === 'timed_out',
  )?.title

  if (isRunning(build)) {
    const now = steps.find((step) => step.status === 'running')?.title
    return {
      is,
      text: now ? `Running ${now}` : 'Starting',
      meta: build.started_at
        ? took(Math.max(0, nowSeconds - build.started_at) * SECOND)
        : undefined,
    }
  }
  if (isGoing(build)) {
    if (build.runner_policy_block_reason) {
      return {
        is: 'bad',
        text: `Blocked: ${BLOCK_REASON[build.runner_policy_block_reason]}`,
        meta: `Queued ${ago(nowSeconds - build.queued_at)}`,
      }
    }
    if (build.approval?.state === 'pending') {
      return {
        is: 'need',
        text: 'Waiting for approval',
        meta: span(nowSeconds - build.approval.requested_at),
      }
    }
    return {
      is,
      text: 'Queued',
      meta: queue ? ahead(queue) : span(nowSeconds - build.queued_at),
    }
  }
  switch (build.status) {
    case 'succeeded':
      return {
        is,
        text: 'Succeeded',
        meta: ran ? `in ${ran} · ${when}` : when,
      }
    case 'failed':
    case 'timed_out': {
      const how = build.status === 'failed' ? 'Failed' : 'Timed out'
      return {
        is,
        text: stoppedAt ? `${how} at ${stoppedAt}` : how,
        meta: ran ? `after ${ran} · ${when}` : when,
      }
    }
    case 'canceled':
      return {
        is,
        text: canceledAs(build),
        meta: when,
      }
    default:
      return { is, text: 'Expired', meta: when }
  }
}

/** Why it was canceled, when it was not simply stopped by hand. */
function canceledAs(build: Build): string {
  if (build.approval?.state === 'rejected') return 'Rejected'
  return build.superseded_by
    ? `Replaced by #${build.superseded_by.build_number}`
    : 'Canceled'
}

/** "Ran longer than 30m", for a build its pipeline's limit stopped. */
export function ranOver(build: Build): string | undefined {
  if (build.status !== 'timed_out') return undefined
  const limit = Number(build.config_snapshot.timeout_secs)
  return limit > 0
    ? `Ran longer than ${took(limit * SECOND).replace(/ 00s$/, '')}`
    : 'Ran longer than its pipeline allows'
}

/** Running builds, then the queue in the order it will run. */
export function movingFirst(builds: ReadonlyArray<Build>): Array<Build> {
  return [
    ...builds
      .filter(isRunning)
      .sort((a, b) => (a.started_at ?? 0) - (b.started_at ?? 0)),
    ...builds
      .filter((build) => isGoing(build) && !isRunning(build))
      .sort((a, b) => a.queued_at - b.queued_at),
  ]
}

/** The glyph for a build in a list: what it is, or what it waits on. */
export function listState(build: Build): StateName {
  if (isGoing(build)) {
    if (build.runner_policy_block_reason) return 'bad'
    if (build.approval?.state === 'pending') return 'need'
  }
  return buildState(build.status)
}

export interface Outcome {
  /** What went wrong, drawn in red. */
  bad: string | undefined
  rest: string
}

/** How a finished build ended, for the end of its row in a list. */
export function outcome(build: Build, nowSeconds: number): Outcome {
  const when = ago(nowSeconds - (build.finished_at ?? build.updated_at))
  switch (build.status) {
    case 'failed':
    case 'timed_out': {
      const results = build.step_results ?? []
      const at = results.find(
        (step) => step.status === 'failed' || step.status === 'timed_out',
      )
      const how = build.status === 'failed' ? 'Failed' : 'Timed out'
      return {
        bad: at
          ? `${how} at ${stepTitle(
              at.name,
              results.map((step) => step.name),
            )}`
          : how,
        rest: when,
      }
    }
    case 'succeeded':
      return {
        bad: undefined,
        rest:
          build.started_at && build.finished_at
            ? `${took((build.finished_at - build.started_at) * SECOND)} · ${when}`
            : when,
      }
    case 'canceled':
      return {
        bad: undefined,
        rest: `${canceledAs(build)} · ${when}`,
      }
    default:
      return { bad: undefined, rest: `Expired · ${when}` }
  }
}

/** Who a build is about: who wrote the commit, or who pressed the button. */
export function personOf(build: Build): string | undefined {
  return build.commit_author ?? build.trigger_actor ?? undefined
}

/** The app a build is of, for its cover. */
export function appOf(build: Build): App {
  return { id: build.project_id, name: build.context?.project_name ?? 'App' }
}

/** Trigger names as the daemon writes them, in words: "tag push". */
export function inWords(value: string): string {
  return value.replace(/[_-]+/g, ' ')
}

export interface BuildDay {
  /** When the day began, in the reader's own time zone. */
  start: number
  builds: Array<Build>
}

/** A list of builds split into days, in the order it came. */
export function byDay(builds: ReadonlyArray<Build>): Array<BuildDay> {
  const days: Array<BuildDay> = []
  for (const build of builds) {
    const start = new Date(build.created_at * 1000).setHours(0, 0, 0, 0) / 1000
    const day = days.at(-1)
    if (day?.start === start) day.builds.push(build)
    else days.push({ start, builds: [build] })
  }
  return days
}

/** How long the build's files are kept: "Until 21 Jan", "For good". */
export function filesStay(
  retention: BuildRetention | null | undefined,
  nowSeconds: number,
): string | undefined {
  if (!retention) return undefined
  if (retention.kept) return 'For good'
  if (retention.kept_by_release) return 'While released'
  if (retention.kept_by_status) return 'By policy'
  return retention.expires_at
    ? `Until ${moment(retention.expires_at, nowSeconds)}`
    : undefined
}
