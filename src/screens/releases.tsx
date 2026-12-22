// Every app's releases: on the board what is on its way through a store,
// then what is stopped, and what everyone has.
import type { Release } from '@oore/client/models'
import { listReleasesOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, For, Show } from 'solid-js'
import { scoped } from '../data/cache'
import { client } from '../data/client'
import { links } from '../data/links'
import {
  destination,
  isStopped,
  liveReleases,
  movingReleases,
  releaseDial,
  releasesLine,
  releaseTicket,
  versionLabel,
} from '../data/releases'
import { nowSeconds } from '../data/time'
import { ActButton, Board, Empty, Page, Section, Ticket } from '../kit'
import { CrashMeter } from './crash-meter'
import { useReleaseActs } from './release-acts'
import { ReleaseRow } from './release-row'

const MOST = 200

function Moving(props: {
  release: Release
  acts: ReturnType<typeof useReleaseActs>
}) {
  const ticket = createMemo(() => releaseTicket(props.release, nowSeconds()))
  const name = () => props.release.project_name ?? 'App'
  return (
    <Ticket
      state={releaseDial(props.release)}
      share={props.release.rollout_fraction}
      big={ticket().big}
      small={ticket().small}
      app={{ id: props.release.project_id, name: name() }}
      title={`${name()} ${versionLabel(props.release)}`}
      meta={destination(props.release)}
      href={links.release(props.release.id)}
    >
      <CrashMeter release={props.release} />
      <For each={props.acts.pair(props.release)} keyed={(act) => act.verb}>
        {(act) => <ActButton act={act()} primary={!act().plain} />}
      </For>
    </Ticket>
  )
}

export default function Releases() {
  const listed = useQuery(() =>
    scoped(listReleasesOptions({ client: client(), query: { limit: MOST } })),
  )
  const every = () => listed.data?.releases ?? []
  const all = createMemo(() => movingReleases(every()))
  const moving = createMemo(() => all().filter((each) => !isStopped(each)))
  const stopped = createMemo(() => all().filter(isStopped))
  const live = createMemo(() => liveReleases(every()))
  const acts = useReleaseActs()
  return (
    <Page
      title="Releases"
      meta={releasesLine(every())}
      even
      board={
        <Show when={moving().length > 0}>
          <Board label="On their way" cells>
            <For each={moving()} keyed={(release) => release.id}>
              {(release) => <Moving release={release()} acts={acts} />}
            </For>
          </Board>
        </Show>
      }
      side={
        <Show when={live().length > 0}>
          <Section title="Live for everyone" count={live().length}>
            <For each={live()} keyed={(release) => release.id}>
              {(release) => <ReleaseRow release={release()} by="app" dated />}
            </For>
          </Section>
        </Show>
      }
    >
      <Show when={stopped().length > 0}>
        <Section title="Stopped" count={stopped().length}>
          <For each={stopped()} keyed={(release) => release.id}>
            {(release) => (
              <ReleaseRow release={release()} by="app" dated>
                <Show when={acts.lead(release())}>
                  {(lead) => <ActButton act={lead()} />}
                </Show>
              </ReleaseRow>
            )}
          </For>
        </Section>
      </Show>
      <Show when={all().length + live().length === 0}>
        <Empty title="No releases yet" />
      </Show>
      <acts.Sheet />
    </Page>
  )
}
