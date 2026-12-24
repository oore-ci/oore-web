// Narrowing the builds list: to an app and its pipeline, a branch, a person,
// how they were started, when, and any words. What was asked lives in the
// address, so a filtered list can be shared and pinned.
import { clockTime, moment } from './time'
import { byEmail, type Named } from './users'

type Word = string | Array<string> | undefined

export interface FilterWords {
  app?: Word
  pipeline?: Word
  branch?: Word
  by?: Word
  how?: Word
  q?: Word
  from?: Word
  to?: Word
}

export interface BuildsAsked {
  app: string
  pipeline: string
  branch: string
  by: string
  how: string
  q: string
  /** Seconds since the epoch, or 0 for no limit. */
  from: number
  to: number
}

function one(word: Word): string {
  return ((Array.isArray(word) ? word[0] : word) ?? '').trim()
}

function second(word: Word): number {
  const at = Number(one(word))
  return Number.isSafeInteger(at) && at > 0 ? at : 0
}

export function askedFrom(search: FilterWords): BuildsAsked {
  return {
    app: one(search.app),
    // A pipeline belongs to an app, and means nothing without it.
    pipeline: one(search.app) ? one(search.pipeline) : '',
    branch: one(search.branch),
    by: one(search.by),
    how: HOW_CHOICES.some(
      (choice) => choice.id !== ANYHOW && choice.id === one(search.how),
    )
      ? one(search.how)
      : '',
    q: one(search.q),
    from: second(search.from),
    to: second(search.to),
  }
}

export function isAsked(asked: BuildsAsked): boolean {
  return Object.values(asked).some(Boolean)
}

/** What the daemon is asked: only the parts that narrow the list. */
export function askedQuery(asked: BuildsAsked) {
  return {
    project_id: asked.app || undefined,
    pipeline_id: asked.pipeline || undefined,
    branch: asked.branch || undefined,
    actor: asked.by || undefined,
    trigger: asked.how || undefined,
    q: asked.q || undefined,
    created_after: asked.from || undefined,
    created_before: asked.to || undefined,
  }
}

/** The same, as the address carries it. An empty part leaves the address. */
export function askedWords(asked: BuildsAsked) {
  return {
    app: asked.app || undefined,
    pipeline: (asked.app && asked.pipeline) || undefined,
    branch: asked.branch.trim() || undefined,
    by: asked.by || undefined,
    how: asked.how || undefined,
    q: asked.q.trim() || undefined,
    from: asked.from ? String(asked.from) : undefined,
    to: asked.to ? String(asked.to) : undefined,
  }
}

interface Thing {
  id: string
  name: string
}

/** "22 Dec 14:00 to 14:30", "Since Mon 14:00": the time asked for. */
export function periodLine(
  from: number,
  to: number,
  now: number,
): string | undefined {
  if (from && to) {
    const last = new Date(to * 1000).toDateString()
    const sameDay = new Date(from * 1000).toDateString() === last
    return `${moment(from, now)} to ${sameDay ? clockTime(to) : moment(to, now)}`
  }
  if (from) return `Since ${moment(from, now)}`
  return to ? `Before ${moment(to, now)}` : undefined
}

/** "FlutterShop · main · Mona Lisa": what the list is narrowed to. */
export function askedLine(
  asked: BuildsAsked,
  apps: ReadonlyArray<Thing>,
  pipelines: ReadonlyArray<Thing>,
  now: number,
  named: Named = byEmail,
): string | undefined {
  const app = asked.app
    ? (apps.find((each) => each.id === asked.app)?.name ?? 'One app')
    : undefined
  const pipeline = asked.pipeline
    ? (pipelines.find((each) => each.id === asked.pipeline)?.name ??
      'One pipeline')
    : undefined
  const how = asked.how
    ? HOW_CHOICES.find((choice) => choice.id === asked.how)?.title
    : undefined
  return (
    [
      asked.q && `“${asked.q}”`,
      app,
      pipeline,
      asked.branch,
      asked.by && named(asked.by),
      how,
      periodLine(asked.from, asked.to, now),
    ]
      .filter(Boolean)
      .join(' · ') || undefined
  )
}

const byName = (named: ReadonlyArray<Thing>) =>
  [...named]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((each) => ({ id: each.id, title: each.name }))

/** Every app first, then the apps by name. */
export const EVERY_APP = 'every'

export function appChoices(apps: ReadonlyArray<Thing>) {
  return [
    { id: EVERY_APP, title: 'Every app' },
    ...byName(apps).map((app) => ({ ...app, app: true })),
  ]
}

export function pipelineChoices(pipelines: ReadonlyArray<Thing>) {
  return [{ id: EVERY_APP, title: 'Every pipeline' }, ...byName(pipelines)]
}

export const ANYHOW = 'any'

/** What starts a build, by the daemon's own words for it. */
export const HOW_CHOICES = [
  { id: ANYHOW, title: 'Anything' },
  { id: 'push', title: 'Push' },
  { id: 'pull_request', title: 'Pull request' },
  { id: 'tag_push', title: 'Tag' },
  { id: 'schedule', title: 'Schedule' },
  { id: 'manual', title: 'By hand' },
  { id: 'api', title: 'API' },
]

export const NOTHING_ASKED = askedFrom({})

const DAY = 24 * 60 * 60
export const ANYTIME = 'any'
/** The time the address already asks for, when it is none of the usual. */
export const AS_ASKED = 'asked'

const PERIODS = [
  { id: 'day', title: 'Last 24 hours', seconds: DAY },
  { id: 'week', title: 'Last 7 days', seconds: 7 * DAY },
  { id: 'month', title: 'Last 30 days', seconds: 30 * DAY },
]

export function whenChoices(asked: BuildsAsked, now: number) {
  const line = periodLine(asked.from, asked.to, now)
  return [
    { id: ANYTIME, title: 'Any time' },
    ...(line ? [{ id: AS_ASKED, title: line }] : []),
    ...PERIODS.map(({ id, title }) => ({ id, title })),
  ]
}

/** What a choice of time asks for. "As asked" keeps what it was. */
export function whenAsked(id: string, asked: BuildsAsked, now: number) {
  if (id === AS_ASKED) return { from: asked.from, to: asked.to }
  const period = PERIODS.find((each) => each.id === id)
  return { from: period ? now - period.seconds : 0, to: 0 }
}

export const ANYONE = 'anyone'

/**
 * Anyone first, then the people who started builds. The person already
 * asked for stays in the list even when the daemon no longer names them.
 */
export function personChoices(
  people: ReadonlyArray<string>,
  asked: string,
  named: Named = byEmail,
) {
  const names = asked && !people.includes(asked) ? [asked, ...people] : people
  return [
    { id: ANYONE, title: 'Anyone' },
    ...names
      .map((name) => ({ id: name, title: named(name) }))
      .toSorted((one, other) => one.title.localeCompare(other.title)),
  ]
}
