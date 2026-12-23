// An app's releases: what stands in each store, a step of the path at a
// time, then the path itself, then what those versions took the place of.
import {
  getProjectStoresOptions,
  listReleasesOptions,
} from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, createSignal, For, Loading, Show } from 'solid-js'
import { answer } from '../data/answer'
import { optional, scoped, when } from '../data/cache'
import { client } from '../data/client'
import { links } from '../data/links'
import { useTracks } from '../data/promotion-actions'
import { standings, versionLabel, type Standing } from '../data/releases'
import { ActButton, Empty, Menu, Section, type Act } from '../kit'
import { useStoreCheck } from './app-health'
import { AppPath } from './app-path'
import { useReleaseActs } from './release-acts'
import { usePromotion } from './release-promote'
import { ReleaseRow } from './release-row'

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

function Store(props: {
  title: string
  rows: ReadonlyArray<Standing>
  acts: Acts
  action?: Act
}) {
  return (
    <Show when={props.rows.length > 0}>
      <Section title={props.title} action={props.action}>
        <For each={props.rows} keyed={(row) => row.release.id}>
          {(row, index) => (
            <StandingRow
              at={row()}
              acts={props.acts}
              // The one above it is the newer version on the same track.
              beside={
                props.rows[index() - 1]?.release.track === row().release.track
              }
            />
          )}
        </For>
      </Section>
    </Show>
  )
}

const FOLDED = 5

function Earlier(props: { rows: ReadonlyArray<Standing> }) {
  const [every, setEvery] = createSignal(false)
  const rest = (): Act | undefined =>
    !every() && props.rows.length > FOLDED
      ? {
          verb: `${props.rows.length - FOLDED} more`,
          onAct: () => {
            setEvery(true)
          },
        }
      : undefined
  return (
    <Show when={props.rows.length > 0}>
      <Section title="Earlier" rest={rest()}>
        <For
          each={every() ? props.rows : props.rows.slice(0, FOLDED)}
          keyed={(row) => row.release.id}
        >
          {(row) => (
            <ReleaseRow
              release={row().release}
              by="version"
              place={row().place}
              replaced
              dated
            />
          )}
        </For>
      </Section>
    </Show>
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
function Nothing(props: {
  projectId: string
  edits: boolean
  unconnected: boolean
}) {
  return (
    <Show when={props.unconnected} fallback={<Empty title="No releases yet" />}>
      <Empty
        title="No store is connected"
        action={
          props.edits
            ? {
                verb: 'Connect a store',
                href: links.appStores(props.projectId),
              }
            : undefined
        }
      />
    </Show>
  )
}

export function AppReleases(props: { projectId: string; edits: boolean }) {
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
  const read = useStoreCheck(() => props.projectId)
  const check = () => (props.edits ? read() : undefined)
  const sorted = createMemo(() =>
    standings(listed.data?.releases ?? [], tracks.environments()),
  )
  const empty = createMemo(
    () =>
      listed.isSuccess && sorted().play.length + sorted().appStore.length === 0,
  )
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
        when={sorted().play.length + sorted().appStore.length > 0}
        fallback={
          <Nothing
            projectId={props.projectId}
            edits={props.edits}
            unconnected={unconnected()}
          />
        }
      >
        <Store
          title="Google Play"
          rows={sorted().play}
          acts={acts}
          action={check()}
        />
        <Store
          title="App Store"
          rows={sorted().appStore}
          acts={acts}
          action={sorted().play.length === 0 ? check() : undefined}
        />
      </Show>
      <AppPath
        projectId={props.projectId}
        edits={props.edits}
        starts={!unconnected()}
        taken={taken()}
      />
      <Earlier rows={sorted().earlier} />
      <acts.Sheet />
    </Show>
  )
}
