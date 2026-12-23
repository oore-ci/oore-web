// Every app's releases: what is stopped, what is on its way, and what
// everyone has.
import type { Release } from '@oore/client/models'
import { listReleasesOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, For, Show } from 'solid-js'
import { scoped } from '../data/cache'
import { client } from '../data/client'
import { links } from '../data/links'
import {
  isStopped,
  liveReleases,
  movingReleases,
  placeOf,
  releaseDial,
  stateLabel,
  versionLabel,
} from '../data/releases'
import { since } from '../data/time'
import { Badge, Empty, Page, Section, Table } from '../kit'
import { useStoreCheck } from './app-health'
import { useReleaseActs } from './release-acts'
import { ReleaseStage } from './release-stage'

const MOST = 200

function Moving(props: {
  title: string
  releases: Array<Release>
  acts: ReturnType<typeof useReleaseActs>
}) {
  return (
    <Show when={props.releases.length > 0}>
      <Section title={props.title} count={props.releases.length} tiled>
        <For each={props.releases} keyed={(release) => release.id}>
          {(release) => <ReleaseStage release={release()} acts={props.acts} />}
        </For>
      </Section>
    </Show>
  )
}

export default function ReleasesScreen() {
  const listed = useQuery(() =>
    scoped(listReleasesOptions({ client: client(), query: { limit: MOST } })),
  )
  const every = () => listed.data?.releases ?? []
  const all = createMemo(() => movingReleases(every()))
  const stopped = createMemo(() => all().filter(isStopped))
  const moving = createMemo(() => all().filter((each) => !isStopped(each)))
  const live = createMemo(() => liveReleases(every()))
  const acts = useReleaseActs()
  const check = useStoreCheck(() => undefined)
  return (
    <Page
      title="Releases"
      action={{ ...check(), verb: 'Check stores', plain: true }}
    >
      <Show
        when={all().length + live().length > 0}
        fallback={<Empty title="No releases yet" />}
      >
        <Moving title="Stopped" releases={stopped()} acts={acts} />
        <Moving title="On the way" releases={moving()} acts={acts} />
        <Show when={live().length > 0}>
          <Section title="Live" count={live().length} bare>
            <Table
              label="Live releases"
              items={live()}
              id={(release) => release.id}
              href={(release) => links.release(release.id)}
              app={(release) => ({
                id: release.project_id,
                name: release.project_name ?? 'App',
              })}
              columns={[
                {
                  title: 'App',
                  cell: (release) => release.project_name ?? 'App',
                },
                { title: 'Version', keep: true, cell: versionLabel },
                { title: 'Store', cell: placeOf },
                {
                  title: 'Status',
                  cell: (release) => (
                    <Badge
                      is={releaseDial(release)}
                      text={stateLabel(release)}
                    />
                  ),
                },
                {
                  title: 'Released',
                  cell: (release) => since(release.updated_at),
                },
              ]}
            />
          </Section>
        </Show>
      </Show>
      <acts.Sheet />
    </Page>
  )
}
