// The clock, as a signal that moves while subscribers listen, so timers stop
// once no view or test observes them.
import { createSignal, getObserver } from 'solid-js'
import { look } from './look'

const TICK_MS = 30_000
const MINUTE = 60
export const HOUR = 60 * MINUTE
export const DAY = 24 * HOUR

function clock(intervalMs: number): () => number {
  let timer: ReturnType<typeof setInterval> | undefined
  let at = Date.now()
  const [tick, setTick] = createSignal(0, {
    unobserved() {
      if (timer !== undefined) {
        clearInterval(timer)
        timer = undefined
      }
    },
  })
  return () => {
    if (getObserver()) {
      if (timer === undefined) {
        at = Date.now()
        timer = setInterval(() => {
          at = Date.now()
          setTick((n) => n + 1)
        }, intervalMs)
      }
      tick()
      return at
    }
    return Date.now()
  }
}

const now = clock(TICK_MS)

/** How many minutes this browser's clock is ahead of UTC. */
export const minutesAhead = (): number => -new Date().getTimezoneOffset()

/** Seconds since the epoch. Tracks the clock. */
export function nowSeconds(): number {
  return Math.floor(now() / 1000)
}

/** "now", "42s", "5m", "3h", "2d": how long `seconds` is, in one unit. */
export function span(seconds: number): string {
  const total = Math.max(0, Math.round(seconds))
  if (total < 5) return 'now'
  if (total < MINUTE) return `${total}s`
  if (total < HOUR) return `${Math.floor(total / MINUTE)}m`
  if (total < DAY) return `${Math.floor(total / HOUR)}h`
  return `${Math.floor(total / DAY)}d`
}

/** The same for how long something took, which is never "now": "2s", "5m". */
export function lasting(seconds: number): string {
  return seconds < 5 ? `${Math.max(0, Math.round(seconds))}s` : span(seconds)
}

/** Oore speaks English, day before month, wherever its reader is. */
export const LANGUAGE = 'en-GB'

const format = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(LANGUAGE, options)
const hours = format({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const weekday = format({ weekday: 'short' })
const DATE = { day: 'numeric', month: 'short' } as const

/** How a day is written, with its year where that is not the reader's own. */
function dater(options: Intl.DateTimeFormatOptions) {
  const near = format(options)
  const far = format({ ...options, year: 'numeric' })
  return (then: Date, at: Date) =>
    (then.getFullYear() === at.getFullYear() ? near : far).format(then)
}
const date = dater(DATE)
const longDate = dater({ ...DATE, weekday: 'short' })

/** "14:05", in the reader's own time zone. The one way Oore writes a time. */
export function clockTime(epochSeconds: number): string {
  return hours.format(epochSeconds * 1000)
}

/**
 * "14:05" today, "Mon 14:05" this week, "12 Dec" before that and
 * "12 Dec 2025" in another year.
 */
export function moment(epochSeconds: number, atSeconds: number): string {
  const then = new Date(epochSeconds * 1000)
  const at = new Date(atSeconds * 1000)
  if (then.toDateString() === at.toDateString()) return hours.format(then)
  return Math.abs(atSeconds - epochSeconds) < 6 * DAY
    ? `${weekday.format(then)} ${hours.format(then)}`
    : date(then, at)
}

/** "12 Dec", or "12 Dec 2025" in another year. */
export function dateName(
  epochSeconds: number,
  atSeconds = nowSeconds(),
): string {
  return date(new Date(epochSeconds * 1000), new Date(atSeconds * 1000))
}

/** "Mon 21 Dec", in the reader's own time zone. */
export function dayName(epochSeconds: number): string {
  return longDate(new Date(epochSeconds * 1000), new Date())
}

/** "Mon 21 Dec 14:05": for what is still to come, where the hour matters. */
export function dayTime(epochSeconds: number): string {
  return `${dayName(epochSeconds)} ${clockTime(epochSeconds)}`
}

/** "GMT+5:30": the reader's own time zone as it is at that time. */
export function zoneName(epochSeconds: number): string {
  return (
    format({ timeZoneName: 'short' })
      .formatToParts(epochSeconds * 1000)
      .find((part) => part.type === 'timeZoneName')?.value ?? ''
  )
}

const two = (n: number) => String(n).padStart(2, '0')

/** "2026-12-28T09:00", as a time field holds it: the reader's own clock. */
export function toField(epochSeconds: number): string {
  const at = new Date(epochSeconds * 1000)
  return `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}T${two(at.getHours())}:${two(at.getMinutes())}`
}

/** The same the other way: seconds since the epoch, or nothing. */
export function fromField(value: string): number | undefined {
  const at = new Date(value).getTime()
  return Number.isNaN(at) ? undefined : Math.floor(at / 1000)
}

let whole: Intl.DateTimeFormat | undefined

/** "Mon, 21 Dec 2026, 14:05:09 GMT+1": what a short time stands for. */
export function exactly(epochSeconds: number): string {
  whole ??= format({
    ...DATE,
    weekday: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
    timeZoneName: 'short',
  })
  return whole.format(epochSeconds * 1000)
}

/**
 * When something `seconds` back was: "just now", "5m ago", its date once a
 * month has passed, or "14:05" for a reader who asked for clock times.
 */
export function ago(seconds: number, times = look().times): string {
  if (times === 'clock' || seconds >= 30 * DAY) {
    const at = nowSeconds()
    return moment(at - seconds, at)
  }
  const said = span(seconds)
  return said === 'now' ? 'just now' : `${said} ago`
}

/** How long ago `epochSeconds` was, or when. Tracks the clock. */
export function since(epochSeconds: number): string {
  return ago(nowSeconds() - epochSeconds)
}

const second = clock(1000)

/**
 * Seconds since the epoch, moving every second. For the one thing on a page
 * that counts up, such as a running build; lists use `nowSeconds`.
 */
export function thisSecond(): number {
  return Math.floor(second() / 1000)
}
