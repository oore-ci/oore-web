// Every app in the stores as one table: a row an app, a column a measure,
// what needs someone first. What a store refuses, what too few people used and
// what was never read are three different things, and each is said.
import type { StoreAppVitals, StoreVitalKind } from '@oore/client/models'
import {
  limitLine,
  NEAR,
  oldNumbers,
  readings,
  unmeasured,
  type Reading,
} from './health'
import { ago } from './time'

type Side = 'play' | 'apple'

/** The measures in the order they stand, and the store each is from. */
export const MEASURES = [
  { kind: 'crash_rate', side: 'play', title: 'Android crashes' },
  { kind: 'anr_rate', side: 'play', title: 'Android ANRs' },
  { kind: 'hang_rate', side: 'apple', title: 'iPhone hangs' },
  { kind: 'launch_time', side: 'apple', title: 'iPhone launch' },
] as const satisfies ReadonlyArray<{
  kind: StoreVitalKind
  side: Side
  title: string
}>

export type Measure = (typeof MEASURES)[number]

/** What one store says about an app. */
interface Told {
  readings: Map<StoreVitalKind, Reading>
  /** The store's words for not answering. */
  refusal: string | undefined
  /** How old the numbers beside a refusal are. */
  old: string | undefined
  /** Why there is no number, where it is not a refusal. */
  empty: string
}

export interface StoreRow {
  id: string
  projectId: string
  name: string
  /** Which package, where the app has more than one. */
  packages: string | undefined
  play: Told | undefined
  apple: Told | undefined
  over: boolean
  unreadable: boolean
  /** How much of its limits its worst number uses. */
  worst: number | undefined
}

function told(app: StoreAppVitals | undefined, now: number): Told | undefined {
  return (
    app && {
      readings: new Map(readings(app).map((each) => [each.kind, each])),
      refusal: app.error ?? undefined,
      old: oldNumbers(app, now),
      empty: unmeasured(app),
    }
  )
}

/** The same app in the other store: by its id, else the next one there is. */
function paired(
  play: ReadonlyArray<StoreAppVitals>,
  apple: ReadonlyArray<StoreAppVitals>,
): Array<[StoreAppVitals | undefined, StoreAppVitals | undefined]> {
  const left = [...apple]
  const twin = (app: StoreAppVitals) => {
    const id = app.app_identifier.toLowerCase()
    return left.findIndex((other) => other.app_identifier.toLowerCase() === id)
  }
  const named = play.map((app) => {
    const at = twin(app)
    return { app, other: at < 0 ? undefined : left.splice(at, 1)[0] }
  })
  return [
    ...named.map(
      ({ app, other }): [StoreAppVitals, StoreAppVitals | undefined] => [
        app,
        other ?? left.shift(),
      ],
    ),
    ...left.map((other): [undefined, StoreAppVitals] => [undefined, other]),
  ]
}

/** Over a limit, not readable, close to one, the rest, and nothing to say. */
function turnOf(row: StoreRow): number {
  if (row.over) return 0
  if (row.unreadable) return 1
  if (row.worst !== undefined) return row.worst >= NEAR ? 2 : 3
  return row.play?.readings.size || row.apple?.readings.size ? 3 : 4
}

function byWorth(one: StoreRow, other: StoreRow): number {
  return (
    turnOf(one) - turnOf(other) ||
    (other.worst ?? -1) - (one.worst ?? -1) ||
    one.name.localeCompare(other.name)
  )
}

/** One row an app, and one more for a second package of it, worst first. */
export function storeRows(
  apps: ReadonlyArray<StoreAppVitals>,
  now: number,
): Array<StoreRow> {
  const byApp = new Map<string, Array<StoreAppVitals>>()
  for (const app of apps) {
    const own = byApp.get(app.project_id)
    if (own) own.push(app)
    else byApp.set(app.project_id, [app])
  }
  return [...byApp.values()]
    .flatMap((own) => {
      const pairs = paired(
        own.filter((app) => app.store === 'google_play'),
        own.filter((app) => app.store === 'app_store'),
      )
      return pairs.flatMap(([android, iphone]): Array<StoreRow> => {
        const app = android ?? iphone
        if (!app) return []
        const play = told(android, now)
        const apple = told(iphone, now)
        const all = [play, apple].flatMap((each) =>
          each ? [...each.readings.values()] : [],
        )
        const used = all.flatMap((each) =>
          each.used === undefined ? [] : [each.used],
        )
        return [
          {
            id: `${app.project_id} ${app.app_identifier}`,
            projectId: app.project_id,
            name: app.project_name,
            packages: pairs.length > 1 ? app.app_identifier : undefined,
            play,
            apple,
            over: all.some((each) => each.over),
            unreadable: Boolean(play?.refusal ?? apple?.refusal),
            worst: used.length > 0 ? Math.max(...used) : undefined,
          },
        ]
      })
    })
    .toSorted(byWorth)
}

/**
 * The measures worth a column: those with a number in some row. A store that
 * gave none at all keeps its first, which says why.
 */
export function measuresIn(rows: ReadonlyArray<StoreRow>): Array<Measure> {
  const has = ({ kind, side }: Measure) =>
    rows.some((row) => row[side]?.readings.has(kind))
  return MEASURES.filter((measure) => {
    if (has(measure)) return true
    const own = MEASURES.filter((each) => each.side === measure.side)
    return (
      own[0]?.kind === measure.kind &&
      !own.some(has) &&
      rows.some((row) => row[measure.side])
    )
  })
}

/** What stands in one cell of the table. */
export type StoreCell =
  | {
      is: 'number'
      reading: Reading
      sub: string | undefined
      /** Where its limit stands in its strip. Old days are not drawn. */
      drawn: number | undefined
      /** The store's refusal is said here, once. */
      refused: boolean
    }
  /** `across` when it speaks for the store's next column too. */
  | { is: 'refused'; why: string; across: boolean }
  | { is: 'words'; text: string }

export function cellOf(
  row: StoreRow,
  measure: Measure,
  shown: ReadonlyArray<Measure>,
): StoreCell {
  const store = row[measure.side]
  if (!store) return { is: 'words', text: '–' }
  const own = shown.filter((each) => each.side === measure.side)
  const first = own[0]?.kind === measure.kind
  const reading = store.readings.get(measure.kind)
  if (reading) {
    return {
      is: 'number',
      reading,
      sub: store.old ?? limitLine(reading) ?? reading.version,
      drawn: store.old === undefined ? reading.limitAt : undefined,
      refused: first && store.refusal !== undefined,
    }
  }
  if (store.refusal !== undefined) {
    return store.readings.size === 0 && first
      ? { is: 'refused', why: store.refusal, across: own.length > 1 }
      : { is: 'words', text: '' }
  }
  return { is: 'words', text: store.empty }
}

/** "Crashes 1.22%" and "ANRs 0.20%", the first in red. */
export type PhoneLine = Array<{ text: string; bad: boolean }>

/** A phone has no room for columns: a line for each store, if it said a thing. */
export function phoneLines(row: StoreRow): Array<PhoneLine> {
  const line = (store: Told | undefined, phone: string): Array<PhoneLine> => {
    if (!store) return []
    const parts = [...store.readings.values()].map((reading) => ({
      text: `${reading.title} ${reading.text}`,
      bad: reading.over,
    }))
    if (store.refusal !== undefined) {
      const text =
        parts.length > 0 ? 'Not readable' : `${phone} is not readable`
      return [[...parts, { text, bad: false }]]
    }
    return [
      parts.length > 0
        ? parts
        : [{ text: `${phone}: ${store.empty.toLowerCase()}`, bad: false }],
    ]
  }
  return [...line(row.play, 'Android'), ...line(row.apple, 'iPhone')]
}

/** Which rows are shown: all, or only what needs someone. */
export const SHOWS = ['all', 'over', 'unreadable'] as const
export type Shows = (typeof SHOWS)[number]

export const SHOW_CHOICES = [
  { id: 'all', title: 'All' },
  { id: 'over', title: 'Over a limit' },
  { id: 'unreadable', title: 'Not readable' },
] as const satisfies ReadonlyArray<{ id: Shows; title: string }>

export const NOTHING_SHOWN = {
  all: 'No app matches',
  over: 'No app is over a limit',
  unreadable: 'Every store is readable',
} satisfies Record<Shows, string>

export function rowsShown(
  rows: ReadonlyArray<StoreRow>,
  show: Shows,
): ReadonlyArray<StoreRow> {
  return show === 'all' ? rows : rows.filter((row) => row[show])
}

/** With more apps than this, a table is searched and narrowed. */
export const MANY = 12

/** Highest first, and what was not measured last. */
export function byMeasure({ kind, side }: Measure) {
  const value = (row: StoreRow) => {
    const reading = row[side]?.readings.get(kind)
    return reading ? reading.value : -1
  }
  return (one: StoreRow, other: StoreRow) => value(other) - value(one)
}

/** "1 over a limit · 1 not readable · Read 2h ago", the oldest read counting. */
export function storesLine(
  apps: ReadonlyArray<StoreAppVitals>,
  rows: ReadonlyArray<StoreRow>,
  now: number,
): string | undefined {
  const over = rows.filter((row) => row.over).length
  const unreadable = rows.filter((row) => row.unreadable).length
  // How old the numbers of a refused store are stands beside them.
  const reads = apps.flatMap((app) =>
    app.refreshed_at && !app.error ? [app.refreshed_at] : [],
  )
  return (
    [
      over > 0 && `${over} over a limit`,
      unreadable > 0 && `${unreadable} not readable`,
      reads.length > 0 && `Read ${ago(now - Math.min(...reads))}`,
    ]
      .filter(Boolean)
      .join(' · ') || undefined
  )
}
