// How an app does on people's phones, by what its stores measured: crashes
// and ANRs against the line the store draws, and what causes them.
import type {
  StoreAppVersion,
  StoreAppVitals,
  StoreErrorIssue,
  StoreVersionVitals,
  StoreVital,
  StoreVitalKind,
  StoreVitalsRefresh,
} from '@oore/client/models'
import type { Mark } from '../kit'
import { ago, dateName, LANGUAGE } from './time'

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
  /** The rate of the 28 days before these, where the store has one. */
  was: string | undefined
  /** Since when it is over its limit: "since 30 Nov", "for over 8 weeks". */
  overSince: string | undefined
  /** Its days, or its versions, oldest first. A day without data is a gap. */
  marks: Array<Mark>
  /** Its drawing in words: "Crashes from 0.31% to 0.42%". */
  range: string
}

// The stores name a day of their own calendar, whatever the reader's is.
const storeDay = new Intl.DateTimeFormat(LANGUAGE, {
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

const DAY_MS = 86_400_000
const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS)

/** Oore looks back 57 days, so what is that old began earlier. */
const LOOKS_BACK = 56

function overSince({ over_since: from, measured_through: to }: StoreVital) {
  if (!from) return undefined
  return to && daysBetween(from, to) >= LOOKS_BACK
    ? 'for over 8 weeks'
    : `since ${pointName(from)}`
}

/**
 * What the 28 days of these apps are: "28 days to 21 Dec". Stores are read
 * hours apart, so two apps can end on two days: "28 days to 20 – 21 Dec".
 * Numbers a refusal left behind say how old they are themselves.
 */
export function daysLine(apps: ReadonlyArray<StoreAppVitals>): string {
  const ends = apps
    .filter((app) => app.store === 'google_play' && !app.error)
    .flatMap((app) => app.vitals.flatMap((each) => each.measured_through ?? []))
    .toSorted()
  const [first, last] = [ends[0], ends.at(-1)]
  return first && last
    ? `28 days to ${storeDay.formatRange(Date.parse(first), Date.parse(last))}`
    : '28 days'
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
    const over = used !== undefined && used >= 1
    const previous = vital.previous ?? undefined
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
        over,
        was: previous === undefined ? undefined : amount(previous, unit),
        overSince: over ? overSince(vital) : undefined,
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

/** The one thing worth saying under a number: since when it is over, its
 * limit, else what it was. */
export function underNumber(reading: Reading): string | undefined {
  const limit = limitLine(reading)
  if (limit) return reading.overSince ?? limit
  return reading.version ?? (reading.was && `was ${reading.was}`)
}

/** Why a store that answered, or was not asked yet, has no number. */
export function unmeasured(app: Pick<StoreAppVitals, 'refreshed_at'>): string {
  return app.refreshed_at ? 'Too few users' : 'Not read yet'
}

/** Numbers that stayed when the store stopped answering say how old they are. */
export function oldNumbers(app: StoreAppVitals): string | undefined {
  return app.error && app.refreshed_at && readings(app).length > 0
    ? `Numbers from ${dateName(app.refreshed_at)}`
    : undefined
}

/** Which limit it is over: "over the crash limit". */
export function overLine(app: StoreAppVitals): string | undefined {
  const over = readings(app).filter((reading) => reading.over)
  const named = over.map(({ kind }) => (kind === 'anr_rate' ? 'ANR' : 'crash'))
  return named.length > 0
    ? `over the ${named.join(' and ')} ${named.length > 1 ? 'limits' : 'limit'}`
    : undefined
}

/** "Crashes 1.22%, limit 1.09%, since 30 Nov". */
export const overNumber = (reading: Reading): string =>
  [
    `${reading.title} ${reading.text}`,
    `limit ${reading.limit}`,
    reading.overSince,
  ]
    .filter(Boolean)
    .join(', ')

/** The same with the numbers: "Crashes 1.22%, limit 1.09%". */
export function overNumbers(app: StoreAppVitals): string | undefined {
  const over = readings(app).filter((reading) => reading.over)
  return over.length > 0
    ? over.map((reading) => overNumber(reading)).join(' · ')
    : undefined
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
  /** The versions it was seen in lately: "2.4.0 to 2.5.0". */
  versions: string | undefined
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

/** "2.5.0", or "code 97" where nobody here built that version. */
const shortVersion = (version: StoreAppVersion): string =>
  version.version_name ?? `code ${version.version_code}`

/** "2.4.0 to 2.5.0". Never "new": the store only looked at 28 days. */
function versionRange({
  first_version: first,
  last_version: last,
}: StoreErrorIssue): string | undefined {
  if (!first || !last) {
    const only = first ?? last
    return only ? shortVersion(only) : undefined
  }
  if (first.version_code === last.version_code) return shortVersion(first)
  // Two builds of one version are told apart by their numbers.
  const [from, to] =
    shortVersion(first) === shortVersion(last)
      ? [first, last].map(versionName)
      : [first, last].map(shortVersion)
  return `${from} to ${to}`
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
    versions: versionRange(found),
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

/** The same from a daemon that counts for itself. */
export function readCounted(
  { failed, read, total, waiting }: StoreVitalsRefresh,
  after: ReadonlyArray<StoreAppVitals>,
  errors: ReadonlyArray<string>,
): string {
  if (read === 0) return errors[0] ?? 'Still reading the stores'
  const refused = after.flatMap((app) => (app.error ? [app.error] : []))
  // Only one that was refused just now can be told by its words.
  const why = failed === 0 ? errors[0] : failed === 1 && refused[0]
  if (waiting === 0 && failed === 0) return why || 'Stores read'
  const count = `Read ${read} of ${total}`
  if (failed > 0 && (failed > 1 || refused.length !== 1))
    return `${count}, ${failed} not readable`
  return why ? `${count}. ${why}` : count
}

// ---- Versions of an app on Google Play.

/** Under a tenth of the people a rate says little: early users are not typical. */
const TYPICAL = 0.1
/** A version almost nobody has is a line in a longer list. */
const WORTH_A_ROW = 0.01

/** "2.5.0 (145)", or "Code 145" when nobody here knows its name. */
export const versionName = (version: StoreAppVersion): string =>
  version.version_name
    ? `${version.version_name} (${version.version_code})`
    : `Code ${version.version_code}`

/** One version, ready for its row. */
export interface VersionLine {
  code: number
  title: string
  name: string
  /** "62%" of the people. */
  people: string | undefined
  crashes: string | undefined
  anrs: string | undefined
  /** Enough people have it for its rates to say something. */
  typical: boolean
  /** It has a row of its own from the start. */
  leads: boolean
}

/** Shares are rounded by the store, so tenths of a percent would pretend. */
const people = (share: number): string =>
  share < WORTH_A_ROW ? 'Under 1%' : `${Math.round(share * PERCENT)}%`

const rate = (value: number | null | undefined) =>
  value === null || value === undefined ? undefined : amount(value, 'ratio')

/** The versions people have, newest first. Nothing when the store told none. */
export function versionLines(
  versions: ReadonlyArray<StoreVersionVitals> | null | undefined,
): Array<VersionLine> {
  return (versions ?? [])
    .toSorted((one, other) => other.version_code - one.version_code)
    .map((version, at) => {
      const share = version.share ?? undefined
      return {
        code: version.version_code,
        title: versionName(version),
        name: version.version_name ?? versionName(version),
        people: share === undefined ? undefined : people(share),
        crashes: rate(version.crash_rate),
        anrs: rate(version.anr_rate),
        typical: share === undefined || share >= TYPICAL,
        leads: at === 0 || share === undefined || share >= WORTH_A_ROW,
      }
    })
}

/**
 * This version and the one before it, when the store has a crash rate of
 * both. The one before is the newest older one that enough people have; else
 * the newest older one there is.
 */
export function versionBeside(
  versions: ReadonlyArray<StoreVersionVitals> | null | undefined,
  code: number | null | undefined,
): [VersionLine, VersionLine] | undefined {
  const known = versionLines(versions).filter((line) => line.crashes)
  const own = known.find((line) => line.code === code)
  const older = known.filter((line) => own && line.code < own.code)
  const before = older.find((line) => line.typical) ?? older[0]
  return own && before && [own, before]
}
