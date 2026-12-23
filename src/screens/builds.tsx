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
import { isTester } from '../data/permissions'
import { session } from '../data/session'
import { ranLine } from '../data/strips'
import { dayTitle, nowSeconds } from '../data/time'
import { Browse, Empty, Group, Views } from '../kit'
import type { BuildFilter } from './build-list'
import { useBuildsFilter } from './builds-filter'
import { BuildItem } from './items'
import { useNarrowTo, useOpenFirst } from './open-first'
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
  const tester = () => isTester(session().role)
  const [show] = useTabParam(SHOWS, 'all', 'show')
  const narrow = useNarrowTo(links.builds())
  const query = createMemo((): BuildFilter => ({
    // A build that did not finish is nothing to test.
    ...(tester() ? { status: 'succeeded' } : filters[show()]),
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
  useOpenFirst(open, () => {
    const first = builds()[0]
    return first && links.beside(location, links.build(first.id))
  })
  const only = () => {
    const text = narrowed.line()
    return text ? { text, onClear: narrowed.clear } : undefined
  }
  return (
    <>
      <Browse
        title="Builds"
        href={`${links.builds()}${links.narrowed(location)}`}
        open={open()}
        views={
          <Show when={!tester()}>
            <Views
              label="Which builds"
              value={show()}
              onChange={(id) =>
                narrow([['show', id === 'all' ? undefined : id]])
              }
              options={[
                { id: 'all', title: 'All' },
                { id: 'failed', title: 'Failed' },
                { id: 'mine', title: 'Mine' },
              ]}
            />
          </Show>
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
                    {(build) => <BuildItem build={build()} known={builds()} />}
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
