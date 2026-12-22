// Every build: on the board what runs and what waits, then what ended, a
// day at a time.
import {
  getBuildInsightsOptions,
  listBuildsOptions,
} from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo } from 'solid-js'
import { answer } from '../data/answer'
import { movingFirst, workload } from '../data/builds'
import { optional } from '../data/cache'
import { client } from '../data/client'
import { useDay } from '../data/use-day'
import { Page, Tabs } from '../kit'
import { BuildList, type BuildFilter } from './build-list'
import { useBuildsFilter } from './builds-filter'
import { NowBoard } from './now-board'
import { useTabParam } from './screen-helpers'

const filters = {
  all: {},
  failed: { status: 'failed,timed_out' },
  mine: { mine: true },
} satisfies Record<string, BuildFilter>

const SHOWS = ['all', 'failed', 'mine'] as const
const RECENT = 50

export default function Builds() {
  const insights = useQuery(() =>
    optional(
      getBuildInsightsOptions({ client: client(), query: { days: 90 } }),
    ),
  )
  // The same question Home asks, so the board is here when the page is.
  const recent = useQuery(() =>
    optional(listBuildsOptions({ client: client(), query: { limit: RECENT } })),
  )
  const known = createMemo(() => answer(recent)?.builds ?? [])
  const day = useDay()
  const narrowed = useBuildsFilter()
  const [show, setShow] = useTabParam(SHOWS, 'all', 'show')
  return (
    <Page
      title="Builds"
      name={narrowed.line()}
      meta={narrowed.line() ?? workload(answer(insights)?.queue, undefined)}
      board={
        <NowBoard
          builds={movingFirst(known())}
          known={[...known(), ...day.builds()]}
          day={day}
        />
      }
      picks={narrowed.picks()}
      action={narrowed.act()}
      menu={narrowed.menu()}
    >
      <Tabs
        label="Which builds"
        value={show()}
        onChange={setShow}
        tabs={[
          {
            id: 'all',
            title: 'All',
            body: () => (
              <BuildList
                filter={{ ...filters.all, ...narrowed.query() }}
                nothing="No builds yet"
                ended={narrowed.line() === undefined}
              />
            ),
          },
          {
            id: 'failed',
            title: 'Failed',
            body: () => (
              <BuildList
                filter={{ ...filters.failed, ...narrowed.query() }}
                nothing="No failed builds"
              />
            ),
          },
          {
            id: 'mine',
            title: 'Mine',
            body: () => (
              <BuildList
                filter={{ ...filters.mine, ...narrowed.query() }}
                nothing="No builds of yours"
              />
            ),
          },
        ]}
      />
      <narrowed.Sheet />
    </Page>
  )
}
