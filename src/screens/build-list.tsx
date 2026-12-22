// A list of builds on one sheet, a day at a time and a page at a time.
import type { Build } from '@oore/client/models'
import { listBuildsOptions } from '@oore/client/solid-query'
import { useQueries } from '@tanstack/solid-query'
import { createMemo, For, Show } from 'solid-js'
import { byDay, isGoing } from '../data/builds'
import { scoped } from '../data/cache'
import { client } from '../data/client'
import { ranLine } from '../data/strips'
import { dayTitle, nowSeconds } from '../data/time'
import { Empty, Group, Section } from '../kit'
import { BuildRow } from './build-row'
import { usePagedList } from './screen-helpers'
import { ShowMoreRow } from './show-more'

const PAGE = 50

export interface BuildFilter {
  status?: string
  mine?: boolean
  project_id?: string
  pipeline_id?: string
  branch?: string
  actor?: string
  trigger?: string
  q?: string
  created_after?: number
  created_before?: number
}

export function BuildList(props: {
  filter: BuildFilter
  /** The one line shown when the filter matches nothing. */
  nothing: string
  /** False where every build is the same app's. */
  app?: boolean
  /** False where every build is the same pipeline's. */
  pipeline?: boolean
  /** The board above already shows what is moving. */
  ended?: boolean
}) {
  // Another filter is another list: it starts at its first page again.
  const { pages, more } = usePagedList(() => JSON.stringify(props.filter))
  const asked = useQueries(() => ({
    queries: Array.from({ length: pages() }, (_, page) =>
      scoped(
        listBuildsOptions({
          client: client(),
          query: { ...props.filter, limit: PAGE, offset: page * PAGE },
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
  const total = () => asked[0]?.data?.total ?? 0
  const loadingMore = () =>
    asked.some((page, index) => index > 0 && page.isPending)
  // The day a build came in, not the one it ended: the list is in that order.
  const days = createMemo(() =>
    byDay(
      props.ended ? builds().filter((build) => !isGoing(build)) : builds(),
    ),
  )

  return (
    <Show when={builds().length > 0} fallback={<Empty title={props.nothing} />}>
      <Section>
        <For each={days()} keyed={(day) => day.start}>
          {(day) => (
            <Group
              title={dayTitle(day().start, nowSeconds())}
              meta={ranLine(day().builds)}
            >
              <For each={day().builds} keyed={(build) => build.id}>
                {(build) => (
                  <BuildRow
                    build={build()}
                    app={props.app}
                    pipeline={props.pipeline}
                    known={builds()}
                  />
                )}
              </For>
            </Group>
          )}
        </For>
      </Section>
      <ShowMoreRow
        shown={builds().length}
        total={total()}
        pending={loadingMore()}
        onMore={more}
      />
    </Show>
  )
}
