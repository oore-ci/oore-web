// A list the daemon answers a page at a time.
import { keepPreviousData, useQueries } from '@tanstack/solid-query'
import { createMemo } from 'solid-js'
import type { ScopedOptions } from '../data/cache'
import type { usePagedList } from './screen-helpers'

export function usePagedQueries<
  Answer extends { total: number },
  Row extends { id: string | number },
>(
  { pages, more }: ReturnType<typeof usePagedList>,
  ask: (page: number) => ScopedOptions<Answer>,
  rowsOf: (answer: Answer) => ReadonlyArray<Row>,
) {
  const asked = useQueries<Array<{ queryFnData: Answer }>>(() => ({
    queries: Array.from({ length: pages() }, (_, page) => ({
      ...ask(page),
      // The rows stay while others are looked for, so nothing blinks and the
      // line being typed in keeps the cursor.
      placeholderData: keepPreviousData,
    })),
  }))
  // The first page is waited for; later ones join the list as they land.
  const rows = createMemo(() => {
    const read = asked.flatMap((page, index) => {
      const ready = index === 0 || (page.isSuccess && !page.isPlaceholderData)
      const data = ready ? page.data : undefined
      return data ? rowsOf(data) : []
    })
    // A row added between two pages moves the rest down one, so the last of a
    // page comes again as the first of the next.
    return [...new Map(read.map((row) => [row.id, row])).values()]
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
  const failed = () => asked.some((page) => page.isError)
  return { rows, total, showMore, loadingMore, failed }
}
