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
  Views,
  When,
  type Column,
} from '../kit'
import { useVitals } from '../data/use-vitals'
import { useStoreCheck } from './app-health'
import { useReleaseFreeze } from './release-freeze'
import { useReleaseActs } from './release-acts'
import { ReleaseStage } from './release-stage'
import { Unread } from './empty-states'
import { useTabParam } from './reactive-hooks'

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
const VERSION: Column<Release> = { title: 'Version', cell: versionLabel }
const STORE: Column<Release> = {
  title: 'Store',
  cell: (release) => storeLines(release).store,
  sort: (a, b) => placeOf(a).localeCompare(placeOf(b)),
}
const TRACK: Column<Release> = {
  title: 'Track',
  spare: true,
  cut: true,
  cell: (release) => storeLines(release).track ?? '–',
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
  sort: (a, b) =>
    stateLabel(a, nowSeconds()).localeCompare(stateLabel(b, nowSeconds())),
}
const ROLLOUT: Column<Release> = {
  title: 'Rollout',
  spare: true,
  has: reaches,
  cell: (release) =>
    reaches(release) ? percent(release.rollout_fraction) : '–',
  sort: (a, b) => a.rollout_fraction - b.rollout_fraction,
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

const SHOWS = ['all', 'moving', 'live'] as const
const SHOW_CHOICES = [
  { id: 'all', title: 'All' },
  { id: 'moving', title: 'In progress' },
  { id: 'live', title: 'Live' },
]

/** What goes by itself and what everyone has, in one table. */
function Listed(props: {
  moving: Array<Release>
  live: Array<Release>
  /** Live releases that were not read, since there are too many. */
  unread: number
  acts: Acts
}) {
  const [show, setShow] = useTabParam(SHOWS, 'all', 'show')
  const both = () => props.moving.length > 0 && props.live.length > 0
  const picked = () => (both() ? show() : 'all')
  const items = createMemo(() => [
    ...(picked() === 'live' ? [] : props.moving),
    ...(picked() === 'moving' ? [] : props.live),
  ])
  const moves = createMemo(() => new Set(props.moving.map(({ id }) => id)))
  /** What comes next, or for one that is live what is unusual about it. */
  const next = (release: Release) =>
    moves().has(release.id)
      ? nextStep(release, nowSeconds(), props.acts.frozen(release))
      : unlessLive(release)
  return (
    <Show when={props.moving.length + props.live.length > 0}>
      <Section
        title={props.moving.length > 0 ? 'Releases' : 'Live'}
        count={items().length}
        aside={
          props.unread > 0 && picked() !== 'moving'
            ? `${props.unread.toLocaleString('en')} older not searched`
            : undefined
        }
        views={
          <Show when={both()}>
            <Views
              label="Which releases"
              value={show()}
              onChange={setShow}
              options={SHOW_CHOICES}
            />
          </Show>
        }
        bare
      >
        <Table
          label="Releases"
          items={items()}
          id={(release) => release.id}
          href={(release) => links.release(release.id)}
          app={appOf}
          find={{ label: 'Search releases', text: found }}
          menu={(release) =>
            moves().has(release.id) ? props.acts.menu(release) : []
          }
          columns={[
            named(next),
            VERSION,
            STORE,
            TRACK,
            ...(props.moving.length > 0 && picked() !== 'live'
              ? [
                  STATE,
                  ROLLOUT,
                  { title: 'Next step', grow: 1.6, cut: true, cell: next },
                ]
              : []),
            {
              title: 'Updated',
              cell: (release) => <When at={release.updated_at} />,
              sort: (a, b) => b.updated_at - a.updated_at,
            },
          ]}
        />
      </Section>
    </Show>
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
  const freeze = useReleaseFreeze(
    () => undefined,
    () => seesEveryApp(session().role),
  )
  return (
    <Page
      title="Releases"
      action={action()}
      other={all().length + out().length > 0 ? freeze.act() : undefined}
      state={freeze.state()}
    >
      <Show
        when={failed() || all().length + out().length > 0}
        fallback={<Empty title="No releases yet" />}
      >
        <Show when={unanswered(moving)}>
          <Unread
            title="Releases in progress did not load"
            onRetry={() => void moving.refetch()}
          />
        </Show>
        <Tiles title="Stopped" releases={stopped()} acts={acts} />
        <Show when={!many()}>
          <Tiles title="In progress" releases={going()} acts={acts} />
        </Show>
        <Show when={unanswered(live)}>
          <Unread
            title="Live releases did not load"
            onRetry={() => void live.refetch()}
          />
        </Show>
        <Listed
          moving={many() ? going() : []}
          live={out()}
          unread={answer(live)?.unread ?? 0}
          acts={acts}
        />
      </Show>
      <acts.Sheet />
      <freeze.Sheet />
    </Page>
  )
}
