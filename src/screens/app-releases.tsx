// An app's releases: what stands in the stores, a step of the path at a
// time, over what those versions took the place of, then the path itself.
import type { Release } from '@oore/client/models'
import {
  getProjectStoresOptions,
  listReleasesOptions,
} from '@oore/client/solid-query'
import type { JSX } from '@solidjs/web'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, For, Loading, Show } from 'solid-js'
import { answer } from '../data/answer'
import { optional, scoped, when } from '../data/cache'
import { client } from '../data/client'
import { links } from '../data/links'
import { useTracks } from '../data/promotion-actions'
import {
  destination,
  percent,
  releaseDial,
  releaseLine,
  standings,
  storeLines,
  versionLabel,
  type Standing,
} from '../data/releases'
import { nowSeconds } from '../data/time'
import { sentence } from '../data/words'
import {
  ActButton,
  Bad,
  Badge,
  Empty,
  Lines,
  Menu,
  Section,
  Table,
  Views,
  When,
  type Act,
  type Column,
} from '../kit'
import { AppPath } from './app-path'
import { useReleaseActs } from './release-acts'
import { usePromotion } from './release-promote'
import { NoStore } from './empty-states'
import { useFolded, useTabParam } from './reactive-hooks'

const MOST = 200

type Acts = ReturnType<typeof useReleaseActs>

/** What can be done about one version where it stands. */
function StandingActs(props: { of: Release; acts: Acts }) {
  const promotion = usePromotion(() => props.of)
  const own = () => props.acts.row(props.of)
  // One that is out to everyone has nothing to do here but move on.
  const promotes = () => own().buttons.length === 0
  const buttons = (): Array<Act> => {
    const promote = promotes() ? promotion.act() : undefined
    return promote ? [promote] : own().buttons
  }
  const menu = () => {
    const promote = promotes() ? undefined : promotion.act()
    return [
      ...(promote?.onAct
        ? [{ title: promote.verb, onAct: promote.onAct }]
        : []),
      ...own().rest,
    ]
  }
  return (
    <>
      {promotion.stands()}
      <For each={buttons()} keyed={(act) => act.verb}>
        {(act) => <ActButton act={act()} />}
      </For>
      <Show when={menu().length > 0}>
        <Loading>
          <Menu
            label={`More for ${versionLabel(props.of)}, ${destination(props.of)}`}
            items={menu()}
          />
        </Loading>
      </Show>
      <promotion.Sheet />
    </>
  )
}

/** A version in the table, and what the ones around it make of it. */
interface Listed extends Standing {
  /** A newer version took its place on the same track. */
  replaced: boolean
  /** It is live while the newer one above it is on its way. */
  beside: boolean
}

const listed =
  (replaced: boolean) =>
  (at: Standing, index: number, all: ReadonlyArray<Standing>): Listed => {
    const above = all[index - 1]?.release
    return {
      ...at,
      replaced,
      beside:
        !replaced &&
        above?.store === at.release.store &&
        above.track === at.release.track,
    }
  }

const storeOf = (at: Standing) => storeLines(at.release).store
/** "TestFlight Beta", and nothing where the store says it all. */
const trackOf = (at: Standing) => {
  const track = at.place.replace(' · ', ' ')
  return track === storeOf(at) ? undefined : track
}

const SHOWS = ['all', 'google_play', 'app_store'] as const
const SHOW_CHOICES = [
  { id: 'all', title: 'All' },
  { id: 'google_play', title: 'Google Play' },
  { id: 'app_store', title: 'App Store' },
]

/** What stands in the stores now, and on request what stood there before. */
function Versions(props: {
  now: ReadonlyArray<Standing>
  earlier: ReadonlyArray<Standing>
  acts: Acts
  freeze?: Act
}) {
  const [show, setShow] = useTabParam(SHOWS, 'all', 'store')
  const both = () =>
    new Set(props.now.map(({ release }) => release.store)).size > 1
  const all = () => !both() || show() === 'all'
  const here = (rows: ReadonlyArray<Standing>) =>
    all() ? rows : rows.filter(({ release }) => release.store === show())
  const { shown, rest } = useFolded(
    () => here(props.earlier),
    () => [],
    (count) =>
      count === 1 ? '1 earlier version' : `${count} earlier versions`,
  )
  const items = createMemo(() => [
    ...here(props.now).map(listed(false)),
    ...shown().map(listed(true)),
  ])
  const lines = createMemo(
    () =>
      new Map(
        items().map((each) => [
          each.release.id,
          releaseLine(each.release, nowSeconds(), {
            replaced: each.replaced,
            beside: each.beside,
            frozen: props.acts.frozen(each.release),
          }),
        ]),
      ),
  )
  const line = (at: Listed) => lines().get(at.release.id)
  const next = (at: Listed) => {
    const fact = line(at)?.fact
    return fact && sentence(fact)
  }
  const columns = createMemo((): [Column<Listed>, ...Array<Column<Listed>>] => [
    {
      title: 'Version',
      cell: (at) => (
        <Lines
          phone={{
            under: [
              all() && both() ? storeOf(at) : undefined,
              trackOf(at),
              next(at),
            ],
          }}
        >
          {versionLabel(at.release)}
        </Lines>
      ),
    },
    ...(both() && all() ? [{ title: 'Store', cell: storeOf }] : []),
    { title: 'Track', cut: true, cell: (at) => trackOf(at) ?? '–' },
    {
      title: 'State',
      keep: true,
      cell: (at) => (
        <Badge
          is={
            line(at)?.said === 'Replaced'
              ? 'skip'
              : releaseDial(at.release, nowSeconds())
          }
          text={line(at)?.said}
        />
      ),
    },
    {
      title: 'Rollout',
      spare: true,
      has: (at) => line(at)?.share !== undefined,
      cell: (at) => {
        const share = line(at)?.share
        return share === undefined ? '–' : percent(share)
      },
    },
    {
      title: 'Details',
      cut: true,
      grow: 1.6,
      cell: (at) => (
        <Show when={line(at)?.over} fallback={next(at) ?? '–'}>
          <Bad>{next(at)}</Bad>
        </Show>
      ),
    },
    {
      title: 'Updated',
      spare: true,
      cell: (at) => <When at={at.release.updated_at} />,
    },
  ])
  return (
    <Section
      title="Versions"
      action={props.freeze}
      views={
        <Show when={both()}>
          <Views
            label="Store"
            value={show()}
            onChange={setShow}
            options={SHOW_CHOICES}
          />
        </Show>
      }
      rest={rest()}
    >
      <Table
        label="Versions"
        columns={columns()}
        items={items()}
        id={(at) => at.release.id}
        href={(at) => links.release(at.release.id)}
        acts={(at) => (
          <Show when={!at.replaced}>
            <StandingActs of={at.release} acts={props.acts} />
          </Show>
        )}
      />
    </Section>
  )
}

/**
 * Whether the app is known to be in no store, asked while nothing stands in
 * one. Somebody who may not see the connections is not told there are none.
 */
function useUnconnected(projectId: () => string, empty: () => boolean) {
  const asked = useQuery(() =>
    when(
      optional(
        getProjectStoresOptions({
          client: client(),
          path: { project_id: projectId() },
        }),
      ),
      empty(),
    ),
  )
  return () => {
    const stores = empty() ? answer(asked) : undefined
    return (
      stores !== undefined &&
      !stores.app_store &&
      !stores.google_play &&
      stores.overrides.length === 0
    )
  }
}

/** Nothing in any store: whether that is for want of a release or a store. */
function Nothing(props: { unconnected: boolean }) {
  return (
    <Show when={props.unconnected} fallback={<Empty title="No releases yet" />}>
      <NoStore projectId={undefined} />
    </Show>
  )
}

export function AppReleases(props: {
  projectId: string
  edits: boolean
  /** Holds every release of the app, or lets them go again. */
  freeze?: Act
  /** The accounts releases go through, for who may change them. */
  stores?: () => JSX.Element
}) {
  const listed = useQuery(() =>
    scoped(
      listReleasesOptions({
        client: client(),
        query: { project_id: props.projectId, limit: MOST },
      }),
    ),
  )
  const tracks = useTracks(() => props.projectId)
  const acts = useReleaseActs()
  const sorted = createMemo(() =>
    standings(listed.data?.releases ?? [], tracks.environments()),
  )
  const now = createMemo(() => [...sorted().play, ...sorted().appStore])
  const empty = createMemo(() => listed.isSuccess && now().length === 0)
  const unconnected = useUnconnected(() => props.projectId, empty)
  const taken = createMemo(
    () =>
      // The first on a step is its newest.
      new Map(
        now()
          .toReversed()
          .flatMap(({ release, stepId }) =>
            stepId ? [[stepId, versionLabel(release)] as const] : [],
          ),
      ),
  )
  return (
    <Show
      when={!listed.isLoadingError}
      fallback={
        <Empty
          title="Releases did not load"
          action={{
            verb: 'Try again',
            pending: listed.isFetching,
            onAct: () => void listed.refetch(),
          }}
        />
      }
    >
      <Show
        when={now().length > 0}
        fallback={
          <Show when={!(props.stores && unconnected())}>
            <Nothing unconnected={unconnected()} />
          </Show>
        }
      >
        <Versions
          now={now()}
          earlier={sorted().earlier}
          acts={acts}
          freeze={props.freeze}
        />
      </Show>
      {props.stores?.()}
      <AppPath
        projectId={props.projectId}
        edits={props.edits}
        starts={!unconnected()}
        taken={taken()}
      />
      <acts.Sheet />
    </Show>
  )
}
