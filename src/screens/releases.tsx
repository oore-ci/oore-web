// Every app's releases: what is stopped, what is on its way, and what
// everyone has.
import type { Release } from '@oore/client/models'
import { createMemo, For, Show } from 'solid-js'
import { answer, unanswered } from '../data/answer'
import { links } from '../data/links'
import { manages, seesEveryApp } from '../data/permissions'
import {
  appOf,
  isStopped,
  movingReleases,
  nextStep,
  percent,
  placeOf,
  reaches,
  releaseDial,
  stateLabel,
  storeLines,
  versionLabel,
} from '../data/releases'
import { session } from '../data/session'
import { nowSeconds } from '../data/time'
import { useEveryApp } from '../data/use-every-app'
import { useLiveReleases, useMovingReleases } from '../data/use-releases'
import {
  Badge,
  Empty,
  Lines,
  Page,
  Section,
  Table,
  When,
  type Column,
} from '../kit'
import { useVitals } from '../data/use-vitals'
import { useStoreCheck } from './app-health'
import { useReleaseActs } from './release-acts'
import { ReleaseStage } from './release-stage'

/** Over this many apps, what goes by itself is a table to look through. */
const FEW_APPS = 12

type Acts = ReturnType<typeof useReleaseActs>

const app = (release: Release) => release.project_name ?? 'App'
const byApp = (a: Release, b: Release) => app(a).localeCompare(app(b))

/** On a phone the name says what the columns that went would have. */
const named = (more?: (release: Release) => string): Column<Release> => ({
  title: 'App',
  grow: 2,
  cell: (release) => (
    <Lines
      phone={{
        under: [
          `${release.version_name ?? versionLabel(release)} · ${placeOf(release)}`,
          more?.(release),
        ],
      }}
    >
      {app(release)}
    </Lines>
  ),
  sort: byApp,
})
const version = (more: (release: Release) => string): Column<Release> => ({
  title: 'Version',
  cell: (release) => (
    <Lines tight={more(release)}>{versionLabel(release)}</Lines>
  ),
})
const STORE: Column<Release> = {
  title: 'Store',
  cell: (release) => (
    <Lines sub={storeLines(release).track}>{storeLines(release).store}</Lines>
  ),
  sort: (a, b) => placeOf(a).localeCompare(placeOf(b)),
}
const STATE: Column<Release> = {
  title: 'State',
  keep: true,
  cell: (release) => (
    <>
      <Badge
        is={releaseDial(release, nowSeconds())}
        text={stateLabel(release, nowSeconds())}
      />
      <Show when={reaches(release)}> {percent(release.rollout_fraction)}</Show>
    </>
  ),
  sort: (a, b) =>
    stateLabel(a, nowSeconds()).localeCompare(stateLabel(b, nowSeconds())) ||
    a.rollout_fraction - b.rollout_fraction,
}
/** Under "Live" only another state is worth a word. */
const unlessLive = (release: Release) => {
  const said = stateLabel(release, nowSeconds())
  return said === 'Live' ? '' : said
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
  const next = (release: Release) =>
    nextStep(release, nowSeconds(), props.acts.frozen(release))
  return (
    <Show when={props.releases.length > 0}>
      <Section title="On the way" count={props.releases.length} bare>
        <Table
          label="Releases on the way"
          items={props.releases}
          id={(release) => release.id}
          href={(release) => links.release(release.id)}
          app={appOf}
          find={{ label: 'Search releases', text: found }}
          menu={(release) => props.acts.menu(release)}
          columns={[
            named(next),
            version(next),
            STORE,
            STATE,
            {
              title: 'Next step',
              grow: 1.6,
              cell: next,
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
          place="live"
          items={props.releases}
          id={(release) => release.id}
          href={(release) => links.release(release.id)}
          app={appOf}
          find={{ label: 'Search live releases', text: found }}
          columns={[
            named(unlessLive),
            version(unlessLive),
            STORE,
            { ...STATE, keep: false, spare: true },
            {
              title: 'Released',
              keep: true,
              cell: (release) => <When at={release.updated_at} />,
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
  const apps = useEveryApp()
  // Read once: the page does not change its shape while it is open.
  const many = createMemo<boolean>(
    (was) => was ?? (!apps.isLoadingError && apps.data.total > FEW_APPS),
  )
  const all = createMemo(() => movingReleases(answer(moving)?.releases ?? []))
  const stopped = createMemo(() => all().filter(isStopped))
  const going = createMemo(() => all().filter((each) => !isStopped(each)))
  const out = createMemo(() => answer(live)?.releases ?? [])
  const failed = () => unanswered(moving) || unanswered(live)
  const acts = useReleaseActs()
  const check = useStoreCheck(() => undefined)
  /** Only who manages an app may have its releases read again. */
  const manager = () =>
    seesEveryApp(session().role) ||
    (!apps.isLoadingError &&
      apps.data.projects.some(
        ({ current_user_role: role }) => role && manages(role),
      ))
  const vitals = useVitals()
  /** Without a store there is nothing to read. */
  const inStores = () =>
    all().length + out().length > 0 ||
    unanswered(vitals) ||
    (answer(vitals)?.apps.length ?? 0) > 0
  const action = () =>
    manager() && inStores() ? { ...check(), plain: true } : undefined
  return (
    <Page title="Releases" action={action()}>
      <Show
        when={failed() || all().length + out().length > 0}
        fallback={<Empty title="No releases yet" />}
      >
        <Show when={unanswered(moving)}>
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
        <Show when={unanswered(live)}>
          <Unread
            title="Live releases did not load"
            onRetry={() => void live.refetch()}
          />
        </Show>
        <Live releases={out()} unread={answer(live)?.unread ?? 0} />
      </Show>
      <acts.Sheet />
    </Page>
  )
}
