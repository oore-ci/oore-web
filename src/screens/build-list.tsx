// A list of builds as a table: looked through by words, and a page at a time.
import type { Build } from '@oore/client/models'
import { listBuildsOptions } from '@oore/client/solid-query'
import type { JSX } from '@solidjs/web'
import { keepPreviousData, useQueries } from '@tanstack/solid-query'
import { createMemo, Show } from 'solid-js'
import { scoped } from '../data/cache'
import { client } from '../data/client'
import { Button } from '../kit'
import { BuildTable } from './build-table'
import { usePagedList, useWords } from './screen-helpers'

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
  /** The words looked for already, where the address carries them. */
  words?: string
  onWords?: (words: string) => void
  /** What else narrows the list, beside the words. */
  tools?: JSX.Element
}) {
  const looked = useWords(
    () => props.words ?? '',
    (words) => props.onWords?.(words),
  )
  const filter = createMemo((): BuildFilter => ({
    ...props.filter,
    q: looked.words() || undefined,
  }))
  // Another filter is another list: it starts at its first page again.
  const { pages, more } = usePagedList(() => JSON.stringify(filter()), 'rows')
  const asked = useQueries(() => ({
    queries: Array.from({ length: pages() }, (_, page) => ({
      ...scoped(
        listBuildsOptions({
          client: client(),
          query: { ...filter(), limit: PAGE, offset: page * PAGE },
        }),
      ),
      // The rows stay while others are looked for, so nothing blinks and the
      // line being typed in keeps the cursor.
      placeholderData: keepPreviousData,
    })),
  }))
  // The first page is waited for; later ones join the list as they land.
  const builds = createMemo(() => {
    const read = asked.flatMap((page, index): Array<Build> => {
      if (index === 0) return page.data?.builds ?? []
      return page.isSuccess && !page.isPlaceholderData ? page.data.builds : []
    })
    // A build that began between two pages moves the rest down one, so the
    // last of a page comes again as the first of the next.
    return [...new Map(read.map((build) => [build.id, build])).values()]
  })
  /** The next page, or first the ones that did not come. */
  const showMore = () => {
    const missing = asked.filter((page) => page.isError)
    if (missing.length === 0) more()
    for (const page of missing) void page.refetch()
  }
  const total = () => asked[0]?.data?.total ?? 0
  const loadingMore = () =>
    asked.some(
      (page, index) =>
        index > 0 &&
        (page.isPending ||
          page.isPlaceholderData ||
          (page.isError && page.isFetching)),
    )

  return (
    <BuildTable
      builds={builds()}
      app={props.app}
      pipeline={props.pipeline}
      search={{
        label: 'Search builds',
        value: looked.typed(),
        onChange: looked.type,
      }}
      tools={props.tools}
      total={total()}
      nothing={looked.words() ? 'Nothing matches' : props.nothing}
    >
      <Show when={builds().length < total()}>
        <Button pending={loadingMore()} onClick={showMore}>
          {asked.some((page) => page.isError) ? 'Try again' : 'Show more'}
        </Button>
      </Show>
    </BuildTable>
  )
}
