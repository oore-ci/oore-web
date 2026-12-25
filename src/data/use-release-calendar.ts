// The dated release work of every app the person can see.
import { getReleaseCalendarOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { optional } from './cache'
import { client } from './client'
import { calendarStart } from './release-calendar'
import { DAY } from './time'

/**
 * How far ahead of the month shown is read, so that an Oore whose next date
 * is weeks away has a calendar too. The daemon gives 100 days at most.
 */
const AHEAD = 98 * DAY

export function useReleaseCalendar(now: () => number, offset: () => number) {
  return useQuery(() => {
    const from = calendarStart(now(), offset())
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
