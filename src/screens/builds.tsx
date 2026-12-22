// Every build, a day at a time, with the one you are on open beside it.
import type { Build } from '@oore/client/models'
import { listBuildsOptions } from '@oore/client/solid-query'
import { useLocation } from '@solidjs/router'
import type { JSX } from '@solidjs/web'
import { useQueries } from '@tanstack/solid-query'
import { createMemo, For, Show } from 'solid-js'
import { byDay } from '../data/builds'
import { scoped } from '../data/cache'
import { client } from '../data/client'
import { links } from '../data/links'
import { ranLine } from '../data/strips'
import { dayTitle, nowSeconds } from '../data/time'
import { Browse, Empty, Group, Views } from '../kit'
import type { BuildFilter } from './build-list'
import { useBuildsFilter } from './builds-filter'
import { BuildItem } from './items'
import { useOpenFirst } from './open-first'
import { usePagedList, useTabParam } from './screen-helpers'
import { ShowMoreRow } from './show-more'

const filters = {
  all: {},
  failed: { status: 'failed,timed_out' },
  mine: { mine: true },
} satisfies Record<string, BuildFilter>

const NOTHING = {
  all: 'No builds yet',
  failed: 'No failed builds',
  mine: 'No builds of yours',
}

const SHOWS = ['all', 'failed', 'mine'] as const
const PAGE = 50

export default function Builds(props: { children?: JSX.Element }) {
  const location = useLocation()
  const narrowed = useBuildsFilter()
  const [show, setShow] = useTabParam(SHOWS, 'all', 'show')
  const query = createMemo((): BuildFilter => ({
    ...filters[show()],
    ...narrowed.query(),
  }))
  // Another filter is another list: it starts at its first page again.
  const { pages, more } = usePagedList(() => JSON.stringify(query()))
  const asked = useQueries(() => ({
    queries: Array.from({ length: pages() }, (_, page) =>
      scoped(
        listBuildsOptions({
          client: client(),
          query: { ...query(), limit: PAGE, offset: page * PAGE },
        }),
      ),
    ),
  }))
  // The first page is waited for; later ones join the list as they land.
  const builds = createMemo(() =>
    asked.flatMap((page, index): Array<Build> => {
      if (index === 0) return page.data?.builds ?? []
      return page.isSuccess ? page.data.builds : []
    }),
  )
  const days = createMemo(() => byDay(builds()))
  const loadingMore = () =>
    asked.some((page, index) => index > 0 && page.isPending)

  const open = () => location.pathname !== links.builds()
  /** What the list is narrowed to stays while its rows are opened. */
  const search = createMemo(() => {
    const words = new URLSearchParams(location.search)
    // These belong to the build that is open, not to the list.
    for (const word of ['step', 'line']) words.delete(word)
    const text = words.toString()
    return text && `?${text}`
  })
  useOpenFirst(open, () => {
    const first = builds()[0]
    return first && `${links.build(first.id)}${search()}`
  })
  const only = () => {
    const text = narrowed.line()
    return text ? { text, onClear: narrowed.clear } : undefined
  }
  return (
    <>
      <Browse
        title="Builds"
        href={`${links.builds()}${search()}`}
        open={open()}
        views={
          <Views
            label="Which builds"
            value={show()}
            onChange={setShow}
            options={[
              { id: 'all', title: 'All' },
              { id: 'failed', title: 'Failed' },
              { id: 'mine', title: 'Mine' },
            ]}
          />
        }
        filter={narrowed.act()}
        menu={narrowed.menu()}
        only={only()}
        list={
          <Show
            when={builds().length > 0}
            fallback={<Empty title={NOTHING[show()]} />}
          >
            <For each={days()} keyed={(day) => day.start}>
              {(day) => (
                <Group
                  title={dayTitle(day().start, nowSeconds())}
                  meta={ranLine(day().builds)}
                >
                  <For each={day().builds} keyed={(build) => build.id}>
                    {(build) => (
                      <BuildItem
                        build={build()}
                        known={builds()}
                        search={search()}
                      />
                    )}
                  </For>
                </Group>
              )}
            </For>
            <ShowMoreRow
              shown={builds().length}
              total={asked[0]?.data?.total ?? 0}
              pending={loadingMore()}
              onMore={more}
            />
          </Show>
        }
      >
        {props.children}
      </Browse>
      <narrowed.Sheet />
    </>
  )
}
