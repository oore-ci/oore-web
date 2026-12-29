// One crash or ANR of an app, as Crashlytics tells it: how it stands, whom it
// reaches, and what one device reported, in words and lines a page can draw.
import type {
  CrashEvent,
  CrashEventSummary,
  CrashFrame,
  CrashlyticsIssue,
  CrashMoment,
  CrashReach,
  CrashReport,
  CrashTrace,
  VersionUse,
} from '@oore/client/models'
import type { LogLine, StateName } from '../kit'
import type { Drawing } from './app-health'
import { errorKind, kindName, type ErrorKind } from './error-kinds'
import { fileSize } from './files'
import { pointName } from './health'
import { devicesText } from './version-use'
import { ago, clockTime, nowSeconds } from './time'

/** Google groups some by where they happen, and says why under it. */
export const crashCause = (
  issue: Pick<CrashlyticsIssue, 'subtitle' | 'title'>,
): string => issue.subtitle || issue.title

export const crashPlace = (
  issue: Pick<CrashlyticsIssue, 'subtitle' | 'title'>,
): string | undefined => (issue.subtitle ? issue.title : undefined)

const SIGNALS = new Map([
  ['early', 'At app start'],
  ['fresh', 'New'],
  ['regressed', 'Came back'],
  ['repetitive', 'Repeats on a device'],
])

/** What Crashlytics noticed about it: "Came back, At app start". */
export const signalsSay = (
  signals: ReadonlyArray<string>,
): string | undefined =>
  signals.map((signal) => SIGNALS.get(signal) ?? signal).join(', ') || undefined

interface Badge {
  is: StateName
  text: string
}

/** What it is, unless somebody closed or muted it in Crashlytics. */
export function crashState({
  issue,
  signals,
  state,
}: Pick<CrashReport, 'issue' | 'signals' | 'state'>): Badge {
  if (state === 'closed') return { is: 'ok', text: 'Closed' }
  if (state === 'muted') return { is: 'none', text: 'Muted' }
  if (signals.includes('regressed')) return { is: 'need', text: 'Came back' }
  const kind = errorKind(issue.kind)
  return { is: kind === 'non_fatal' ? 'none' : 'bad', text: kindName(kind) }
}

/** "14 on 9 devices": how often, and to how many. */
export function reachText({
  devices,
  events,
}: Pick<CrashReach, 'devices' | 'events'>): string {
  const times = events == null ? undefined : events.toLocaleString('en')
  if (devices == null) return times ?? 'Unknown'
  return times ? `${times} on ${devicesText(devices)}` : devicesText(devices)
}

export interface VersionCrash {
  id: string
  kind: ErrorKind
  cause: string
  place: string | undefined
  badge: Badge
  reach: string
}

/**
 * The errors of a version, the ones it brought first. An older daemon only
 * knows those.
 */
export function crashesOf(
  { new_issues: brought }: Pick<VersionUse, 'new_issues'>,
  listed: ReadonlyArray<CrashlyticsIssue> | undefined,
): Array<VersionCrash> {
  const fresh = new Map((brought ?? []).map((each) => [each.id, each]))
  const badgeOf = (each: { id: string; kind: string }) => {
    const own = fresh.get(each.id)
    if (own?.regressed) return { is: 'need' as const, text: 'Came back' }
    const what = kindName(errorKind(each.kind))
    return own
      ? { is: 'bad' as const, text: `New ${what === 'ANR' ? what : 'crash'}` }
      : { is: 'none' as const, text: what }
  }
  return (listed ?? brought ?? [])
    .toSorted(
      (one, other) =>
        Number(fresh.has(other.id)) - Number(fresh.has(one.id)) ||
        (other.devices ?? 0) - (one.devices ?? 0),
    )
    .map((each) => ({
      id: each.id,
      kind: errorKind(each.kind),
      cause: crashCause(each),
      place: crashPlace(each),
      badge: badgeOf(each),
      reach: reachText({
        devices: each.devices,
        events: 'events' in each ? each.events : undefined,
      }),
    }))
}

/** Its days, unless Crashlytics did not count them. */
export function crashDrawing(
  days: ReadonlyArray<CrashReach>,
): Drawing | undefined {
  if (days.length < 2) return undefined
  return {
    label: 'A day',
    days: days.map((day) => pointName(day.name)),
    keys: [
      { name: 'Reports', tone: 1 },
      { name: 'Devices', tone: 2 },
    ],
    lines: [
      { of: 'Reports', points: days.map((day) => day.events ?? null) },
      { of: 'Devices', points: days.map((day) => day.devices ?? null) },
    ],
    say: (value) => Math.round(value).toLocaleString('en'),
  }
}

export interface Part {
  name: string
  share: number
  text: string
}

/** Each version, device or system with its part of all reports. */
export function partsOf(found: ReadonlyArray<CrashReach>): Array<Part> {
  const count = (each: CrashReach) => each.events ?? each.devices ?? 0
  const all = found.reduce((sum, each) => sum + count(each), 0)
  return found
    .toSorted((one, other) => count(other) - count(one))
    .map((each) => ({
      name: each.name || 'Unknown',
      share: all > 0 ? count(each) / all : 0,
      text: reachText(each),
    }))
}

/** "2h ago, Pixel 8, Android (14)". */
export const eventName = (
  event: Pick<CrashEventSummary, 'at' | 'device' | 'system'>,
  now = nowSeconds(),
): string =>
  [event.at && ago(now - event.at), event.device, event.system]
    .filter(Boolean)
    .join(', ')

const placeOf = (frame: CrashFrame): string | undefined => {
  if (!frame.file) return frame.library ?? undefined
  return frame.line ? `${frame.file}:${frame.line}` : frame.file
}

/** The stack as it reads in a terminal, the app's own calls standing out. */
export function stackLines(trace: CrashTrace): Array<LogLine> {
  const mixed = trace.frames.some((frame) => frame.own)
  return trace.frames.map((frame, at) => {
    const place = placeOf(frame)
    return {
      n: at + 1,
      text: place ? `${frame.symbol} (${place})` : frame.symbol,
      kind: frame.blamed ? 'err' : mixed && !frame.own ? 'dim' : undefined,
    }
  })
}

/** "Caused by StateError", "Thread main". */
export function stackTitle(trace: CrashTrace): string {
  if (trace.kind === 'thread') return `Thread ${trace.title}`
  return trace.caused_previous ? `Caused by ${trace.title}` : trace.title
}

/** What broke, apart from the threads that were only there. */
export function stacksOf(event: Pick<CrashEvent, 'traces'>) {
  const lead = event.traces.filter(
    (trace) => trace.kind === 'exception' || trace.blamed,
  )
  const first = lead.length > 0 ? lead : event.traces.slice(0, 1)
  return {
    lead: first,
    rest: event.traces.filter((trace) => !first.includes(trace)),
  }
}

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)

const room = (free?: number | null, used?: number | null) =>
  free != null && used != null
    ? `${fileSize(free)} free of ${fileSize(free + used)}`
    : free == null
      ? undefined
      : `${fileSize(free)} free`

/** The device and the state it was in. What nobody knows is left out. */
export function eventFacts(event: CrashEvent): Array<{
  label: string
  value: string
}> {
  const { event: about } = event
  return [
    { label: 'Version', value: about.version },
    { label: 'Device', value: about.device },
    { label: 'System', value: about.system },
    { label: 'Architecture', value: event.architecture },
    {
      label: 'App was in',
      value: event.process_state && capital(event.process_state),
    },
    {
      label: 'Orientation',
      value: event.orientation && capital(event.orientation),
    },
    { label: 'Memory', value: room(event.memory_free, event.memory_used) },
    { label: 'Storage', value: room(event.storage_free, event.storage_used) },
    {
      label: 'Rooted or jailbroken',
      value: event.modified_system ? 'Yes' : undefined,
    },
    { label: 'User ID', value: event.session?.user_id },
  ].flatMap(({ label, value }) => (value ? [{ label, value }] : []))
}

/** Log lines and analytics events in the order they happened. */
export function momentLines(session: {
  logs: Array<CrashMoment>
  breadcrumbs: Array<CrashMoment>
}): Array<LogLine> {
  return [
    ...session.logs.map((each) => ({ ...each, event: false })),
    ...session.breadcrumbs.map((each) => ({ ...each, event: true })),
  ]
    .toSorted((one, other) => (one.at ?? 0) - (other.at ?? 0))
    .map((each, index) => ({
      n: index + 1,
      at: each.at ? clockTime(each.at) : undefined,
      text: each.text,
      kind: each.event ? ('cmd' as const) : undefined,
    }))
}
