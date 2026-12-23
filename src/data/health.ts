// How an app does on people's phones, by what its stores measured: crashes
// and ANRs against the line the store draws, and what causes them.
import type {
  StoreAppVitals,
  StoreErrorIssue,
  StoreVital,
  StoreVitalKind,
} from '@oore/client/models'
import type { Mark } from '../kit'
import { ago, moment } from './time'

const VITAL = {
  crash_rate: 'Crashes',
  anr_rate: 'ANRs',
  hang_rate: 'Hangs',
  launch_time: 'Launch',
} satisfies Record<StoreVitalKind, string>

const PERCENT = 100
/** The limit stands in the middle, so a rate past it has room to show. */
const LIMIT_AT = 0.5
/** From this share of the limit on, how close it is to the limit is worth a line. */
export const NEAR = 0.75

const amount = (value: number, unit: string) =>
  unit === 'ratio'
    ? `${(value * PERCENT).toFixed(2)}%`
    : `${Math.round(value * 10) / 10} ${unit}`

export function storeName(app: Pick<StoreAppVitals, 'store'>): string {
  return app.store === 'app_store' ? 'App Store' : 'Google Play'
}

/** Whose phones a store's numbers come from. */
export function phoneName(app: Pick<StoreAppVitals, 'store'>): string {
  return app.store === 'app_store' ? 'iPhone' : 'Android'
}

/** One thing a store measures, ready to be drawn and said. */
export interface Reading {
  kind: StoreVitalKind
  title: string
  value: number
  text: string
  /** Where the store starts to count it against the app. */
  limit: string | undefined
  /** How much of the limit is used: 1 is at it. Absent without a limit. */
  used: number | undefined
  /** 0 to 1, with the limit at `limitAt`. */
  share: number
  limitAt: number | undefined
  /** At its limit or past it, which is where the store starts to count. */
  over: boolean
  /** The app version it is of, where the store measures by version. */
  version: string | undefined
  /** What it was before: the version before this one. */
  before: { text: string; at: string } | undefined
  /** Its days, or its versions, oldest first. A day without data is a gap. */
  marks: Array<Mark>
  /** Its drawing in words: "Crashes from 0.31% to 0.42%". */
  range: string
}

// The stores name a day of their own calendar, whatever the reader's is.
const storeDay = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})

/** "2026-11-30" reads as "30 Nov"; a version stays as it is. */
function pointName(label: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(label)
    ? storeDay.format(Date.parse(label))
    : label
}

interface Measured {
  label: string
  value: number
}

const measuredIn = (vital: StoreVital): Array<Measured> =>
  vital.points.flatMap(({ label, value }) =>
    value === null || value === undefined ? [] : [{ label, value }],
  )

/**
 * Every strip of one measure has the same scale: from nothing to twice its
 * limit. Without a limit the highest one is the scale.
 */
function marksOf(vital: StoreVital, known: ReadonlyArray<Measured>) {
  const top = vital.threshold
    ? vital.threshold / LIMIT_AT
    : Math.max(...known.map((point) => point.value), Number.MIN_VALUE)
  return vital.points.map(({ label, value }): Mark => {
    const name = pointName(label)
    return value === null || value === undefined
      ? { is: 'none', size: 0, title: `${name}: no data` }
      : {
          is: 'plain',
          size: Math.min(1, value / top),
          title: `${name}: ${amount(value, vital.unit)}`,
        }
  })
}

function rangeOf(vital: StoreVital, known: ReadonlyArray<Measured>): string {
  const title = VITAL[vital.kind]
  if (known.length === 0) return title
  const values = known.map((point) => point.value)
  const low = amount(Math.min(...values), vital.unit)
  const high = amount(Math.max(...values), vital.unit)
  return low === high ? `${title} ${low}` : `${title} from ${low} to ${high}`
}

/** What a store measured, in the order it matters. Nothing measured, nothing said. */
export function readings(
  app: Pick<StoreAppVitals, 'vitals' | 'store'>,
): Array<Reading> {
  return app.vitals.flatMap((vital) => {
    const { value, unit } = vital
    if (value === null || value === undefined) return []
    const limit = vital.threshold || undefined
    const used = limit === undefined ? undefined : value / limit
    const known = measuredIn(vital)
    // The App Store measures a version, and its value is the newest one's.
    const [last, before] = app.store === 'app_store' ? known.toReversed() : []
    return [
      {
        kind: vital.kind,
        title: VITAL[vital.kind],
        value,
        text: amount(value, unit),
        limit: limit === undefined ? undefined : amount(limit, unit),
        used,
        share: used === undefined ? LIMIT_AT : Math.min(1, used * LIMIT_AT),
        limitAt: limit === undefined ? undefined : LIMIT_AT,
        over: used !== undefined && used >= 1,
        version: last?.label,
        before: before && {
          text: amount(before.value, unit),
          at: before.label,
        },
        marks: marksOf(vital, known),
        range: rangeOf(vital, known),
      } satisfies Reading,
    ]
  })
}

/** "limit 1.09%" for a number past it, "79% of limit" for one close to it. */
export function limitLine(reading: Reading): string | undefined {
  if (reading.used === undefined || reading.used < NEAR) return undefined
  return reading.over
    ? `limit ${reading.limit}`
    : `${Math.floor(reading.used * PERCENT)}% of limit`
}

/** Why a store that answered, or was not asked yet, has no number. */
export function unmeasured(app: Pick<StoreAppVitals, 'refreshed_at'>): string {
  return app.refreshed_at ? 'Too few users' : 'Not read yet'
}

/** Numbers that stayed when the store stopped answering say how old they are. */
export function oldNumbers(
  app: StoreAppVitals,
  now: number,
): string | undefined {
  return app.error && app.refreshed_at && readings(app).length > 0
    ? `Numbers from ${moment(app.refreshed_at, now)}`
    : undefined
}

/** "Crashes 0.42% · ANRs 0.31%". */
export function vitalsLine(app: StoreAppVitals): string | undefined {
  const lines = readings(app).map(
    (reading) => `${reading.title} ${reading.text}`,
  )
  return lines.length > 0 ? lines.join(' · ') : undefined
}

/** The numbers over their limit, named: "Crashes over the limit". */
export function overLine(app: StoreAppVitals): string | undefined {
  const over = readings(app).filter((reading) => reading.over)
  return over.length > 0
    ? `${over.map((reading) => reading.title).join(' and ')} over the limit`
    : undefined
}

/** The same with the numbers: "Crashes 1.22%, limit 1.09%". */
export function overNumbers(app: StoreAppVitals): string | undefined {
  const over = readings(app).filter((reading) => reading.over)
  return over.length > 0
    ? over
        .map(({ title, text, limit }) => `${title} ${text}, limit ${limit}`)
        .join(' · ')
    : undefined
}

/** What needs someone about a store's numbers: a refusal, or a limit passed. */
export function vitalsTrouble(app: StoreAppVitals): string | undefined {
  return app.error ?? overLine(app)
}

/** The numbers of one app, and of one store of it when that is asked. */
export function vitalsOf(
  apps: ReadonlyArray<StoreAppVitals>,
  projectId: string,
  store?: StoreAppVitals['store'],
): Array<StoreAppVitals> {
  return apps.filter(
    (app) => app.project_id === projectId && (!store || app.store === store),
  )
}

export interface Issue {
  key: string
  anr: boolean
  /** The cause as the store wrote it. */
  whole: string
  /** "IllegalStateException": the last word of the cause's own name. */
  cause: string
  location: string
  people: string
  reports: string
  last: string | undefined
  url: string | undefined
  app: StoreAppVitals
}

const counted = (n: number, one: string, many: string) =>
  `${n.toLocaleString('en')} ${n === 1 ? one : many}`

/** `java.lang.OutOfMemoryError` reads as `OutOfMemoryError`. */
function shortCause(cause: string): string {
  return /^[\w$]+(\.[\w$]+)+$/.test(cause)
    ? cause.slice(cause.lastIndexOf('.') + 1)
    : cause
}

function issue(app: StoreAppVitals, found: StoreErrorIssue, now: number) {
  return {
    key: `${app.store} ${app.app_identifier} ${found.kind} ${found.cause} ${found.location}`,
    anr: found.kind === 'anr',
    whole: found.cause,
    cause: shortCause(found.cause),
    location: found.location,
    people: counted(found.users, 'person', 'people'),
    reports: counted(found.reports, 'report', 'reports'),
    last: found.last_reported_at
      ? ago(now - found.last_reported_at)
      : undefined,
    url: found.url ?? undefined,
    app,
  } satisfies Issue
}

/** Every crash and ANR of these apps, the ones most people meet first. */
export function issuesOf(
  apps: ReadonlyArray<StoreAppVitals>,
  now: number,
): Array<Issue> {
  return apps
    .flatMap((app) => app.issues.map((found) => ({ app, found })))
    .toSorted((one, other) => other.found.users - one.found.users)
    .map(({ app, found }) => issue(app, found, now))
}

const storeKey = (app: StoreAppVitals) =>
  `${app.project_id} ${app.store} ${app.app_identifier}`

/** An answer this young was read by the press that asked for it. */
const JUST_READ = 60

/**
 * What a press of "Check now" did. A daemon reads some of the stores at a
 * time and stops waiting for slow ones, so it counts what truly came back.
 */
export function readSaid(
  before: ReadonlyArray<StoreAppVitals>,
  after: ReadonlyArray<StoreAppVitals>,
  /** What went wrong while the releases were read. */
  errors: ReadonlyArray<string>,
  now: number,
): string {
  const was = new Map(before.map((app) => [storeKey(app), app.refreshed_at]))
  const read = after.filter(
    (app) =>
      app.refreshed_at &&
      (app.refreshed_at !== was.get(storeKey(app)) ||
        app.refreshed_at > now - JUST_READ),
  ).length
  const refused = after.flatMap((app) => (app.error ? [app.error] : []))
  // Slow stores are read after the press has stopped waiting for them.
  if (read + refused.length === 0)
    return errors[0] ?? 'Still reading the stores'
  const count = `Read ${read} of ${after.length}`
  if (refused.length > 1) return `${count}, ${refused.length} not readable`
  const why = refused[0] ?? errors[0]
  return why ? `${count}. ${why}` : count
}
