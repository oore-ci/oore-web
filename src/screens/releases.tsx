// Every app's releases: what is on its way through a store, and what is out
// to everyone.
import type { Release } from '@oore/client/models'
import { listReleasesOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, Show } from 'solid-js'
import { scoped } from '../data/cache'
import { client } from '../data/client'
import { links } from '../data/links'
import {
  destination,
  liveReleases,
  movingReleases,
  releasesLine,
  versionLabel,
} from '../data/releases'
import { since } from '../data/time'
import { Empty, Page, Section, Table, type Column } from '../kit'
import { MovingReleases } from './moving-releases'

const MOST = 200

const columns: [Column<Release>, ...Array<Column<Release>>] = [
  { title: 'App', cell: (release) => release.project_name ?? 'App' },
  { title: 'Track', keep: true, cell: destination },
  { title: 'Version', keep: true, cell: versionLabel },
  {
    title: 'Live',
    fit: true,
    keep: true,
    cell: (release) => since(release.updated_at),
  },
]

export default function Releases() {
  const listed = useQuery(() =>
    scoped(listReleasesOptions({ client: client(), query: { limit: MOST } })),
  )
  const every = () => listed.data?.releases ?? []
  const moving = createMemo(() => movingReleases(every()))
  const live = createMemo(() => liveReleases(every()))
  return (
    <Page title="Releases" meta={releasesLine(every())}>
      <Show
        when={moving().length + live().length > 0}
        fallback={<Empty title="No releases yet" />}
      >
        <Show when={moving().length > 0}>
          <Section title="Moving" count={moving().length}>
            <MovingReleases releases={moving()} />
          </Section>
        </Show>
        <Show when={live().length > 0}>
          <Section title="Live for everyone" count={live().length}>
            <Table
              label="Live for everyone"
              columns={columns}
              items={live()}
              id={(release) => release.id}
              state={() => 'ok'}
              href={(release) => links.release(release.id)}
            />
          </Section>
        </Show>
      </Show>
    </Page>
  )
}
