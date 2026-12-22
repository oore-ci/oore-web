// What the board says: a running build as a ticket with the time it has
// left, a waiting one as a line of the queue, and a build's steps as ticks.
import type { Build } from '@oore/client/models'
import type { App, Ran, StateName, Waiting } from '../kit'
// The file itself, not the kit's index: this module also runs in tests.
import { took } from '../kit/took'
import {
  appOf,
  isGoing,
  listState,
  personOf,
  type Verdict,
} from './builds'
import { links } from './links'
import { ranFor, typicalRun } from './pace'
import { stepState } from './steps'
import { ago, clockTime, span } from './time'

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

export interface Going extends Left {
  id: string
  state: StateName
  app: App
  title: string
  meta: string
  href: string
}

const pipelineOf = (build: Build) =>
  [build.context?.pipeline_name, build.workflow].filter(Boolean).join(' · ')

/** A build a runner works on, once it has begun. */
export function going(
  build: Build,
  known: ReadonlyArray<Build>,
  now: number,
): Going {
  const app = appOf(build)
  return {
    id: build.id,
    state: 'run',
    app,
    title: build.commit_title ?? `Build #${build.build_number}`,
    meta: [`${app.name} #${build.build_number}`, pipelineOf(build)]
      .filter(Boolean)
      .join(' · '),
    href: links.build(build.id),
    ...timeLeft(build.started_at ?? now, typicalRun(build, known), now),
  }
}

/** Has a runner begun it? One that was only given out is still starting. */
export const hasBegun = (build: Build): boolean =>
  build.started_at != null && isGoing(build)

function waits(build: Build, now: number): string {
  if (build.status === 'assigned' || build.status === 'running') {
    return 'Starting'
  }
  if (build.runner_policy_block_reason) {
    return `Blocked ${span(now - build.queued_at)}`
  }
  if (build.approval?.state === 'pending') {
    return `Approval ${span(now - build.approval.requested_at)}`
  }
  return `Queued ${span(now - build.queued_at)}`
}

/** A build that waits its turn, as one line. */
export function waiting(build: Build, now: number): Waiting {
  const state = listState(build)
  return {
    id: build.id,
    state: state === 'run' ? 'wait' : state,
    app: appOf(build),
    title: `#${build.build_number} ${build.context?.pipeline_name ?? build.commit_title ?? ''}`.trim(),
    text: waits(build, now),
    href: links.build(build.id),
  }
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

export interface News {
  by: string
  /** "pushed", "built", "ran", "canceled". */
  did: string
  /** What follows the build: "in 16m", "which failed". */
  how: string
  at: number
}

/** A build as a sentence about the person who started it. */
export function news(build: Build): News {
  const by = personOf(build) ?? 'Oore'
  const at = build.finished_at ?? build.started_at ?? build.queued_at
  if (isGoing(build)) return { by, did: 'started', how: '', at }
  const lasted = ranFor(build)
  switch (build.status) {
    case 'succeeded':
      return {
        by,
        did: 'built',
        how: lasted === undefined ? '' : `in ${span(lasted)}`,
        at,
      }
    case 'canceled':
      return { by, did: 'ran', how: 'which was canceled', at }
    default:
      return { by, did: 'ran', how: 'which failed', at }
  }
}

export interface Hero {
  state: StateName
  share: number | undefined
  /** Inside the dial. */
  big: string
  small: string | undefined
  title: string
  why: string | undefined
  facts: Array<string>
}

const MINUTE = 60

/** "8m" over "16s": how long it took, as a dial has room for it. */
function inDial(seconds: number) {
  return seconds < MINUTE
    ? { big: span(seconds), small: undefined }
    : {
        big: span(seconds),
        small: `${String(Math.round(seconds) % MINUTE).padStart(2, '0')}s`,
      }
}

/**
 * How one build stands, for the board of its page. `said` is its verdict in
 * words, `cause` the line of its log that explains it, and `extra` what else
 * is known: its last pass, its files.
 */
export function hero(
  build: Build,
  said: Verdict,
  typical: number | undefined,
  cause: string | undefined,
  extra: ReadonlyArray<string>,
  now: number,
): Hero {
  const usually = typical ? [`usually ${took(typical * SECOND)}`] : []
  if (hasBegun(build)) {
    const left = timeLeft(build.started_at ?? now, typical, now)
    const [big, ...rest] = left.big.split(' ')
    return {
      state: 'run',
      share: left.share,
      big: left.big === 'Almost done' ? '…' : big,
      small: rest.join(' ') || 'so far',
      title: left.big === 'Almost done' ? left.big : 'Building',
      why:
        left.share !== undefined && left.share < 1
          ? `Ready ${left.small}`
          : left.small === 'so far'
            ? undefined
            : `Longer than usual`,
      facts: [
        `${took(Math.max(0, now - (build.started_at ?? now)) * SECOND)} so far`,
        ...usually,
        ...extra,
      ],
    }
  }
  if (isGoing(build)) {
    return {
      state: said.is,
      share: undefined,
      big: span(now - (build.approval?.requested_at ?? build.queued_at)),
      small: 'waiting',
      title: said.text,
      why: said.is === 'wait' ? said.meta : undefined,
      facts: [...usually, ...extra],
    }
  }
  const lasted = ranFor(build) ?? 0
  const when = ago(now - (build.finished_at ?? build.updated_at))
  if (build.status === 'succeeded') {
    return {
      state: 'ok',
      share: undefined,
      ...inDial(lasted),
      title: 'Passed',
      why: cause,
      facts: [when, ...usually, ...extra],
    }
  }
  return {
    state: said.is,
    share: typical ? Math.min(1, lasted / typical) : undefined,
    big: span(lasted),
    small: typical ? `of ${span(typical)}` : undefined,
    title: said.text,
    why: cause,
    facts: [`${took(lasted * SECOND)} in`, when, ...extra],
  }
}

/**
 * How one pipeline goes: what runs now, how its newest build ended, how long
 * one takes and how many pass.
 */
export function pipelineTickets(
  builds: ReadonlyArray<Build>,
  now: number,
): Array<Going> {
  const newest = builds.find((build) => !isGoing(build))
  const good = builds.find((build) => build.status === 'succeeded')
  const typical = good && typicalRun(good, builds)
  const ended = builds.filter(
    (build) => !isGoing(build) && build.status !== 'canceled',
  )
  const passed = ended.filter((build) => build.status === 'succeeded')
  const app = builds[0] && appOf(builds[0])
  if (!app) return []
  const running = builds
    .filter(hasBegun)
    .slice(0, 1)
    .map((build) => going(build, builds, now))
  return [
    ...running,
    ...(newest
      ? [
          {
            id: newest.id,
            state: listState(newest),
            app,
            share: undefined,
            big: newest.status === 'succeeded' ? 'Passed' : 'Failed',
            small: ago(now - (newest.finished_at ?? newest.updated_at)),
            title: newest.commit_title ?? `Build #${newest.build_number}`,
            meta: [`#${newest.build_number}`, personOf(newest)]
              .filter(Boolean)
              .join(' · '),
            href: links.build(newest.id),
          },
        ]
      : []),
    ...(typical && ended.length > 0
      ? [
          {
            id: 'usual',
            state: 'rollout' as const,
            app,
            share: passed.length / ended.length,
            big: `${Math.round((passed.length / ended.length) * 100)}%`,
            small: 'passed',
            title: `Usually ${took(typical * SECOND)}`,
            meta: `${ended.length} builds in ${span(now - (ended.at(-1)?.queued_at ?? now))}`,
            href: '',
          },
        ]
      : []),
  ]
}
