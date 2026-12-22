// An app's releases: the line from its first testers to everyone, a lane for
// each store, then what was on those tracks before.
import type { Release } from '@oore/client/models'
import { listReleasesOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, For, Show } from 'solid-js'
import { scoped } from '../data/cache'
import { client } from '../data/client'
import { links } from '../data/links'
import { byTrack, lanesOf } from '../data/releases'
import { nowSeconds } from '../data/time'
import { Board, Empty, Line, Section } from '../kit'
import { CrashMeter } from './crash-meter'
import { useReleaseActs } from './release-acts'
import { ReleaseRow } from './release-row'

const MOST = 200

/** What stands on each track now, with what can be done about it there. */
export function AppLine(props: { releases: ReadonlyArray<Release> }) {
  const acts = useReleaseActs()
  const lanes = createMemo(() =>
    lanesOf(props.releases, nowSeconds()).map((lane) => ({
      title: lane.title,
      stops: lane.stops.map(({ release, ...stop }) => ({
        ...stop,
        href: links.release(release.id),
        meter: () => <CrashMeter release={release} />,
        acts: acts.pair(release),
      })),
    })),
  )
  return (
    <Show when={lanes().length > 0}>
      <Board label="In the stores">
        <Line lanes={lanes()} />
      </Board>
      <acts.Sheet />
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
  const sorted = () => byTrack(listed.data?.releases ?? [])
  return (
    <Show
      when={(listed.data?.releases.length ?? 0) > 0}
      fallback={<Empty title="No releases yet" />}
    >
      <AppLine releases={listed.data?.releases ?? []} />
      <Show when={sorted().earlier.length > 0}>
        <Section title="Earlier">
          <For each={sorted().earlier} keyed={(release) => release.id}>
            {(release) => <ReleaseRow release={release()} by="version" dated />}
          </For>
        </Section>
      </Show>
    </Show>
  )
}
