// A list of builds as a table: looked through by words, and a page at a time.
import type { ListBuildsData } from '@oore/client/models'
import { listBuildsOptions } from '@oore/client/solid-query'
import type { JSX } from '@solidjs/web'
import { createMemo, Show } from 'solid-js'
import { scoped } from '../data/cache'
import { client } from '../data/client'
import { Button } from '../kit'
import { BuildTable } from './build-table'
import { usePagedQueries } from './paged-queries'
import { usePagedList, useWords } from './screen-helpers'

const PAGE = 50

export type BuildFilter = Omit<
  NonNullable<ListBuildsData['query']>,
  'limit' | 'offset'
>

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
  const {
    rows: builds,
    total,
    showMore,
    loadingMore,
    failed,
  } = usePagedQueries(
    usePagedList(() => JSON.stringify(filter()), 'rows'),
    (page) =>
      scoped(
        listBuildsOptions({
          client: client(),
          query: { ...filter(), limit: PAGE, offset: page * PAGE },
        }),
      ),
    (answer) => answer.builds,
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
          {failed() ? 'Try again' : 'Show more'}
        </Button>
      </Show>
    </BuildTable>
  )
}
