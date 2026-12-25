// The release calendar: the days of a month in the reader's own time zone,
// and what falls on each across the apps they can see.
import type { ReleaseCalendarEntry } from '@oore/client/models'
import { getReleaseCalendarOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import type { CalendarDay, CalendarMark } from '../kit'
import { optional } from './cache'
import { client } from './client'
import { links } from './links'
import { clockTime, DAY, dayName, LANGUAGE } from './time'

/**
 * How far ahead of the month shown is read, so that an Oore whose next date
 * is weeks away has a calendar too. The daemon gives 100 days at most.
 */
const AHEAD = 98 * DAY

const seconds = (date: Date) => Math.floor(date.getTime() / 1000)

/** The month `offset` months from the one `now` is in. */
const monthOf = (now: number, offset: number): Date => {
  const at = new Date(now * 1000)
  return new Date(at.getFullYear(), at.getMonth() + offset, 1)
}

/** The Monday its first week starts on. */
function firstDay(month: Date): Date {
  const back = (month.getDay() + 6) % 7
  return new Date(month.getFullYear(), month.getMonth(), 1 - back)
}

const long = new Intl.DateTimeFormat(LANGUAGE, {
  month: 'long',
  year: 'numeric',
})

export const monthName = (now: number, offset: number): string =>
  long.format(monthOf(now, offset))

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function says(entry: ReleaseCalendarEntry): Pick<CalendarMark, 'is' | 'note'> {
  switch (entry.kind) {
    case 'submission':
      switch (entry.submission_status) {
        case 'failed':
          return { is: 'bad', note: 'Not submitted' }
        case 'submitting':
          return { is: 'run', note: 'Submitting for review' }
        case 'submitted':
          return { is: 'ok', note: 'Submitted for review' }
        default:
          return { is: 'wait', note: 'Submits for review' }
      }
    case 'store_release':
      return { is: 'wait', note: 'Apple releases it' }
    case 'rollout_step':
      return { is: 'rollout', note: 'Next rollout step' }
    case 'live':
      return { is: 'live', note: 'Went live' }
  }
}

function mark(entry: ReleaseCalendarEntry): CalendarMark {
  const { is, note } = says(entry)
  return {
    id: `${entry.kind}:${entry.release_id}:${entry.at}`,
    is,
    title: [entry.project_name, entry.version_name].filter(Boolean).join(' '),
    note: `${note} ${clockTime(entry.at)}`,
    href: links.release(entry.release_id),
  }
}

/** Whole weeks, from the Monday before the month to the Sunday after it. */
export function monthDays(
  now: number,
  offset: number,
  entries: ReadonlyArray<ReleaseCalendarEntry>,
): Array<CalendarDay> {
  const month = monthOf(now, offset)
  const start = firstDay(month)
  const today = new Date(now * 1000).toDateString()
  const byDay = new Map<string, Array<CalendarMark>>()
  for (const entry of entries) {
    const day = new Date(entry.at * 1000).toDateString()
    byDay.set(day, [...(byDay.get(day) ?? []), mark(entry)])
  }
  const last = new Date(month.getFullYear(), month.getMonth() + 1, 0)
  const lead = (month.getDay() + 6) % 7
  const cells = Math.ceil((lead + last.getDate()) / 7) * 7
  return Array.from({ length: cells }, (_, index) => {
    // By the calendar, not by 24 hours: a day may have 23 or 25.
    const day = new Date(
      start.getFullYear(),
      start.getMonth(),
      start.getDate() + index,
    )
    return {
      number: day.getDate(),
      name: dayName(seconds(day)),
      today: day.toDateString() === today,
      outside: day.getMonth() !== month.getMonth(),
      marks: byDay.get(day.toDateString()) ?? [],
    }
  })
}

export function useReleaseCalendar(now: () => number, offset: () => number) {
  return useQuery(() => {
    const from = seconds(firstDay(monthOf(now(), offset())))
    return {
      ...optional(
        getReleaseCalendarOptions({
          client: client(),
          query: { from, to: from + AHEAD },
        }),
      ),
      // A copy: the next month is written into what this one gave, and that
      // must not be the cached answer, or coming back shows the wrong month.
      select: (found) =>
        found && { entries: found.entries.map((entry) => ({ ...entry })) },
    }
  })
}
