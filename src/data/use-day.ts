// The builds of the last 24 hours, for the strip that draws them. One
// question with a key that never changes: the window moves with the clock,
// and a key that moved with it would start the page over every half hour.
import type { Build } from '@oore/client/models'
import { listBuilds } from '@oore/client/operations'
import { useQuery } from '@tanstack/solid-query'
import { createMemo } from 'solid-js'
import { answer } from './answer'
import { spared } from './cache'
import { client } from './client'
import { session } from './session'
import { dayLine, dayMarks, dayStart, SLOT } from './strips'
import { nowSeconds } from './time'

const PAGE = 200
/** A thousand builds a day is more than one Oore runs. */
const MOST_PAGES = 5

export function useDay() {
  const asked = useQuery(() => {
    const api = client()
    const { instance, token } = session()
    return spared({
      queryKey: [instance.id, { _id: 'buildsOfTheDay', tags: ['Builds'] }],
      enabled: !!token,
      queryFn: async ({ signal }): Promise<Array<Build>> => {
        const found: Array<Build> = []
        const after = dayStart(Math.floor(Date.now() / 1000))
        for (let page = 0; page < MOST_PAGES; page += 1) {
          const { builds, total } = await listBuilds({
            client: api,
            query: { created_after: after, limit: PAGE, offset: page * PAGE },
            signal,
          })
          found.push(...builds)
          if (builds.length < PAGE || found.length >= total) break
        }
        return found
      },
    })
  })
  const builds = createMemo(() => answer(asked) ?? [])
  // Slots move twice an hour; the marks stay still between ticks.
  const slot = createMemo(() => Math.floor(nowSeconds() / SLOT) * SLOT)
  return {
    builds,
    marks: createMemo(() => dayMarks(builds(), slot())),
    line: createMemo(() => dayLine(builds(), slot())),
  }
}
