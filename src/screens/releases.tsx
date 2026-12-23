// Every app's releases: what is stopped, what is on its way, and what
// everyone has.
import type { Release } from '@oore/client/models'
import { listProjectsOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, For, Show } from 'solid-js'
import { answer } from '../data/answer'
import { optional } from '../data/cache'
import { client } from '../data/client'
import { links } from '../data/links'
import {
  isStaged,
  isStopped,
  movingReleases,
  nextStep,
  percent,
  placeOf,
  releaseDial,
  stateLabel,
  versionLabel,
} from '../data/releases'
import { nowSeconds, since } from '../data/time'
import { useLiveReleases, useMovingReleases } from '../data/use-releases'
import { Badge, Empty, Page, Section, Table, type Column } from '../kit'
import { useStoreCheck } from './app-health'
import { useReleaseActs } from './release-acts'
import { ReleaseStage } from './release-stage'

/** Over this many apps, what goes by itself is a table to look through. */
const FEW_APPS = 12

type Acts = ReturnType<typeof useReleaseActs>

const app = (release: Release) => release.project_name ?? 'App'
const byApp = (a: Release, b: Release) => app(a).localeCompare(app(b))
const cover = (release: Release) => ({
  id: release.project_id,
  name: app(release),
})

const APP: Column<Release> = { title: 'App', grow: 1.3, cell: app, sort: byApp }
const VERSION: Column<Release> = {
  title: 'Version',
  keep: true,
  cell: versionLabel,
}
const STORE: Column<Release> = {
  title: 'Store',
  cell: placeOf,
  sort: (a, b) => placeOf(a).localeCompare(placeOf(b)),
}
const STATE: Column<Release> = {
  title: 'State',
  keep: true,
  cell: (release) => (
    <Badge
      is={releaseDial(release, nowSeconds())}
      text={stateLabel(release, nowSeconds())}
    />
  ),
}

const found = (release: Release) =>
  [app(release), versionLabel(release), placeOf(release)].join(' ')

function Tiles(props: { title: string; releases: Array<Release>; acts: Acts }) {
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

function OnTheWay(props: { releases: Array<Release>; acts: Acts }) {
  return (
    <Show when={props.releases.length > 0}>
      <Section title="On the way" count={props.releases.length} bare>
        <Table
          label="Releases on the way"
          items={props.releases}
          id={(release) => release.id}
          href={(release) => links.release(release.id)}
          app={cover}
          find={{ label: 'Search releases', text: found }}
          menu={(release) => props.acts.menu(release)}
          columns={[
            APP,
            VERSION,
            STORE,
            STATE,
            {
              title: 'Progress',
              cell: (release) =>
                isStaged(release) ? percent(release.rollout_fraction) : '–',
              sort: (a, b) => a.rollout_fraction - b.rollout_fraction,
            },
            {
              title: 'Next step',
              grow: 1.6,
              cell: (release) =>
                nextStep(release, nowSeconds(), props.acts.frozen(release)),
            },
          ]}
        />
      </Section>
    </Show>
  )
}

function Live(props: { releases: Array<Release>; unread: number }) {
  return (
    <Show when={props.releases.length > 0}>
      <Section
        title="Live"
        count={props.releases.length}
        aside={
          props.unread > 0
            ? `${props.unread.toLocaleString('en')} older not searched`
            : undefined
        }
        bare
      >
        <Table
          label="Live releases"
          items={props.releases}
          id={(release) => release.id}
          href={(release) => links.release(release.id)}
          app={cover}
          find={{ label: 'Search live releases', text: found }}
          columns={[
            APP,
            VERSION,
            STORE,
            STATE,
            {
              title: 'Released',
              cell: (release) => since(release.updated_at),
              sort: (a, b) => b.updated_at - a.updated_at,
            },
          ]}
        />
      </Section>
    </Show>
  )
}

/** A source that failed says so in words, and only for itself. */
function Unread(props: { title: string; onRetry: () => void }) {
  return (
    <Empty
      title={props.title}
      action={{ verb: 'Try again', onAct: () => props.onRetry() }}
    />
  )
}

export default function ReleasesScreen() {
  const moving = useMovingReleases()
  const live = useLiveReleases()
  const counted = useQuery(() =>
    optional(listProjectsOptions({ client: client(), query: { limit: 1 } })),
  )
  // Read once: the page does not change its shape while it is open.
  const many = createMemo<boolean>(
    (was) => was ?? (answer(counted)?.total ?? 0) > FEW_APPS,
  )
  const all = createMemo(() =>
    moving.isLoadingError ? [] : movingReleases(moving.data?.releases ?? []),
  )
  const stopped = createMemo(() => all().filter(isStopped))
  const going = createMemo(() => all().filter((each) => !isStopped(each)))
  const out = createMemo(() =>
    live.isLoadingError ? [] : (live.data?.releases ?? []),
  )
  const failed = () => moving.isLoadingError || live.isLoadingError
  const acts = useReleaseActs()
  const check = useStoreCheck(() => undefined)
  return (
    <Page title="Releases" action={{ ...check(), plain: true }}>
      <Show
        when={failed() || all().length + out().length > 0}
        fallback={<Empty title="No releases yet" />}
      >
        <Show when={moving.isLoadingError}>
          <Unread
            title="Releases on the way did not load"
            onRetry={() => void moving.refetch()}
          />
        </Show>
        <Tiles title="Stopped" releases={stopped()} acts={acts} />
        <Show
          when={many()}
          fallback={<Tiles title="On the way" releases={going()} acts={acts} />}
        >
          <OnTheWay releases={going()} acts={acts} />
        </Show>
        <Show when={live.isLoadingError}>
          <Unread
            title="Live releases did not load"
            onRetry={() => void live.refetch()}
          />
        </Show>
        <Live releases={out()} unread={live.data?.unread ?? 0} />
      </Show>
      <acts.Sheet />
    </Page>
  )
}
