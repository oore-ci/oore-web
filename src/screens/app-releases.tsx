// An app's releases: what stands on each track of each store, then what was
// on those tracks before.
import type { Release } from '@oore/client/models'
import { listReleasesOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, For, Show } from 'solid-js'
import { scoped } from '../data/cache'
import { client } from '../data/client'
import { byTrack } from '../data/releases'
import { ActButton, Empty, Section } from '../kit'
import { useReleaseActs } from './release-acts'
import { ReleaseRow } from './release-row'

const MOST = 200

function Tracks(props: {
  title: string
  releases: Array<Release>
  acts?: ReturnType<typeof useReleaseActs>
}) {
  return (
    <Show when={props.releases.length > 0}>
      <Section title={props.title}>
        <For each={props.releases} keyed={(release) => release.id}>
          {(release) => (
            <ReleaseRow release={release()} by="version" dated>
              <For
                each={props.acts?.pair(release()) ?? []}
                keyed={(act) => act.verb}
              >
                {(act) => <ActButton act={act()} />}
              </For>
            </ReleaseRow>
          )}
        </For>
      </Section>
    </Show>
  )
}

export function AppReleases(props: { projectId: string }) {
  const listed = useQuery(() =>
    scoped(
      listReleasesOptions({
        client: client(),
        query: { project_id: props.projectId, limit: MOST },
      }),
    ),
  )
  const acts = useReleaseActs()
  const sorted = createMemo(() => byTrack(listed.data?.releases ?? []))
  return (
    <Show
      when={(listed.data?.releases.length ?? 0) > 0}
      fallback={<Empty title="No releases yet" />}
    >
      <Tracks title="App Store" releases={sorted().appStore} acts={acts} />
      <Tracks title="Google Play" releases={sorted().play} acts={acts} />
      <Tracks title="Earlier" releases={sorted().earlier} />
      <acts.Sheet />
    </Show>
  )
}
