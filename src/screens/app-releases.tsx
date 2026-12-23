// An app's releases: what stands on each track of each store, then what was
// on those tracks before.
import type { Release } from '@oore/client/models'
import { listReleasesOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, createSignal, For, Show } from 'solid-js'
import { scoped } from '../data/cache'
import { client } from '../data/client'
import { byTrack } from '../data/releases'
import { ActButton, Empty, Section, type Act } from '../kit'
import { useStoreCheck } from './app-health'
import { AppPath } from './app-path'
import { useReleaseActs } from './release-acts'
import { ReleaseRow } from './release-row'

const MOST = 200

function Tracks(props: {
  title: string
  releases: Array<Release>
  acts?: ReturnType<typeof useReleaseActs>
  action?: Act
  /** What is left out, on the last line. */
  rest?: Act
}) {
  return (
    <Show when={props.releases.length > 0}>
      <Section title={props.title} action={props.action} rest={props.rest}>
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

const FOLDED = 5

export function AppReleases(props: { projectId: string; edits: boolean }) {
  const listed = useQuery(() =>
    scoped(
      listReleasesOptions({
        client: client(),
        query: { project_id: props.projectId, limit: MOST },
      }),
    ),
  )
  const acts = useReleaseActs()
  const check = useStoreCheck(() => props.projectId)
  const [every, setEvery] = createSignal(false)
  const sorted = createMemo(() => byTrack(listed.data?.releases ?? []))
  return (
    <>
      <Show
        when={(listed.data?.releases.length ?? 0) > 0}
        fallback={<Empty title="No releases yet" />}
      >
        <Tracks
          title="App Store"
          releases={sorted().appStore}
          acts={acts}
          action={check()}
        />
        <Tracks
          title="Google Play"
          releases={sorted().play}
          acts={acts}
          action={sorted().appStore.length === 0 ? check() : undefined}
        />
      </Show>
      <AppPath projectId={props.projectId} edits={props.edits} />
      <Tracks
        title="Earlier"
        releases={
          every() ? sorted().earlier : sorted().earlier.slice(0, FOLDED)
        }
        rest={
          !every() && sorted().earlier.length > FOLDED
            ? {
                verb: `${sorted().earlier.length - FOLDED} more`,
                onAct: () => {
                  setEvery(true)
                },
              }
            : undefined
        }
      />
      <acts.Sheet />
    </>
  )
}
