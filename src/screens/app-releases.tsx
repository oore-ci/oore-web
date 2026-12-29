// An app's releases: what stands in the stores, a step of the path at a
// time, over what those versions took the place of, then the path itself.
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
import { useTracks } from '../data/promotion-actions'
import {
  byVersion,
  standings,
  versionLabel,
  type Standing,
} from '../data/releases'
import { ActButton, Empty, Menu, Section, Views, type Act } from '../kit'
import { AppPath } from './app-path'
import { useReleaseActs } from './release-acts'
import { usePromotion } from './release-promote'
import { ReleaseRow } from './release-row'
import { NoStore } from './empty-states'
import { useFolded, useTabParam } from './reactive-hooks'

const MOST = 200

type Acts = ReturnType<typeof useReleaseActs>

/** One version where it stands, with what can be done about it there. */
function StandingRow(props: { at: Standing; beside: boolean; acts: Acts }) {
  const release = () => props.at.release
  const promotion = usePromotion(release)
  const own = () => props.acts.row(release())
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
    <ReleaseRow
      release={release()}
      by="version"
      place={props.at.place}
      beside={props.beside}
      frozen={props.acts.frozen(release())}
      says={promotion.stands()}
      dated
    >
      <For each={buttons()} keyed={(act) => act.verb}>
        {(act) => <ActButton act={act()} />}
      </For>
      <Show when={menu().length > 0}>
        <Loading>
          <Menu
            label={`More for ${versionLabel(release())}, ${props.at.place}`}
            items={menu()}
          />
        </Loading>
      </Show>
      <promotion.Sheet />
    </ReleaseRow>
  )
}

const beside = (above: Standing | undefined, row: Standing) =>
  above?.release.store === row.release.store &&
  above.release.track === row.release.track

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
  const now = createMemo(() => here(props.now))
  const { shown, rest } = useFolded(
    () => here(props.earlier),
    () => [],
    (count) =>
      count === 1 ? '1 earlier version' : `${count} earlier versions`,
  )
  /** A track of Google Play says whose it is where both stores are listed. */
  const place = (at: Standing) =>
    both() && all() && at.release.store === 'google_play'
      ? `Google Play ${at.place}`
      : at.place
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
      <For each={now()} keyed={(row) => row.release.id}>
        {(row, index) => (
          <StandingRow
            at={{ ...row(), place: place(row()) }}
            acts={props.acts}
            // The one above it is the newer version on the same track.
            beside={beside(now()[index() - 1], row())}
          />
        )}
      </For>
      <For each={shown()} keyed={(row) => row.release.id}>
        {(row) => (
          <ReleaseRow
            release={row().release}
            by="version"
            place={place(row())}
            replaced
            dated
          />
        )}
      </For>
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
  const now = createMemo(() => [
    ...byVersion(sorted().play),
    ...byVersion(sorted().appStore),
  ])
  const empty = createMemo(() => listed.isSuccess && now().length === 0)
  const unconnected = useUnconnected(() => props.projectId, empty)
  const taken = createMemo(
    () =>
      new Set(
        [...sorted().play, ...sorted().appStore].flatMap(({ stepId }) =>
          stepId ? [stepId] : [],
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
          earlier={byVersion(sorted().earlier, [
            ...sorted().play,
            ...sorted().appStore,
          ])}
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
