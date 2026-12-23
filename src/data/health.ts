// How an app does on people's phones, by what its stores measured: crashes
// and ANRs against the line the store draws, and what causes them.
import type {
  StoreAppVitals,
  StoreErrorIssue,
  StoreVital,
  StoreVitalKind,
} from '@oore/client/models'
import type { Mark } from '../kit'
import { ago } from './time'

const VITAL = {
  crash_rate: 'Crashes',
  anr_rate: 'ANRs',
  hang_rate: 'Hangs',
  launch_time: 'Launch',
} satisfies Record<StoreVitalKind, string>

const PERCENT = 100
/** The limit stands in the middle, so a rate past it has room to show. */
const LIMIT_AT = 0.5

const amount = (value: number, unit: string) =>
  unit === 'ratio'
    ? `${(value * PERCENT).toFixed(2)}%`
    : `${Math.round(value * 10) / 10} ${unit}`

export function storeName(app: Pick<StoreAppVitals, 'store'>): string {
  return app.store === 'app_store' ? 'App Store' : 'Google Play'
}

/** One thing a store measures, ready to be drawn and said. */
export interface Reading {
  kind: StoreVitalKind
  title: string
  text: string
  /** Where the store starts to count it against the app. */
  limit: string | undefined
  /** 0 to 1, with the limit at `limitAt`. */
  share: number
  limitAt: number | undefined
  over: boolean
  /** Its days, or its versions, oldest first. */
  marks: Array<Mark>
  /** What moved, in words: "0.31% to 0.42%". */
  moved: string
}

function marksOf(vital: StoreVital): Array<Mark> {
  const known = vital.points.flatMap((point) =>
    point.value === null || point.value === undefined
      ? []
      : [{ label: point.label, value: point.value }],
  )
  const top = Math.max(
    ...known.map((point) => point.value),
    vital.threshold ?? 0,
    Number.MIN_VALUE,
  )
  return known.map(({ label, value }) => ({
    is: vital.threshold && value > vital.threshold ? 'bad' : 'ok',
    size: value / top,
    title: `${label}: ${amount(value, vital.unit)}`,
  }))
}

/** What a store measured, in the order it matters. Nothing measured, nothing said. */
export function readings(app: Pick<StoreAppVitals, 'vitals'>): Array<Reading> {
  return app.vitals.flatMap((vital) => {
    const { value, unit } = vital
    if (value === null || value === undefined) return []
    const limit = vital.threshold ?? undefined
    const first = vital.points[0]?.value
    const last = vital.points.at(-1)?.value
    return [
      {
        kind: vital.kind,
        title: VITAL[vital.kind],
        text: amount(value, unit),
        limit: limit === undefined ? undefined : amount(limit, unit),
        share: limit ? Math.min(1, (value / limit) * LIMIT_AT) : LIMIT_AT,
        limitAt: limit === undefined ? undefined : LIMIT_AT,
        over: limit !== undefined && value > limit,
        marks: marksOf(vital),
        moved:
          first == null || last == null
            ? ''
            : `${amount(first, unit)} to ${amount(last, unit)}`,
      },
    ]
  })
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

/** What all stores say together, for the column beside them. */
export function storeFigures(
  apps: ReadonlyArray<StoreAppVitals>,
): Array<{ label: string; value: string }> {
  const measured = apps.filter((app) => app.vitals.length > 0)
  const issues = apps.flatMap((app) => app.issues)
  const total = (of: (issue: StoreErrorIssue) => number) =>
    issues.reduce((sum, each) => sum + of(each), 0).toLocaleString('en')
  return [
    { label: 'Measured', value: `${measured.length} of ${apps.length}` },
    {
      label: 'Over limit',
      value: String(apps.filter((app) => overLine(app)).length),
    },
    { label: 'Reached', value: `${total((each) => each.users)} people` },
    { label: 'Reported', value: `${total((each) => each.reports)} times` },
  ]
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
