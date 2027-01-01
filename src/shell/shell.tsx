// The frame every screen sits in: the sidebar on the left, the panel with its
// bar beside it, tabs at the foot of a phone, and over the page the one Notice
// for a state that blocks the app.
import type { User, UserRole } from '@oore/client/models'
import { getMeOptions } from '@oore/client/solid-query'
import { useIsRouting, useLocation } from '@solidjs/router'
import type { JSX } from '@solidjs/web'
import { useQuery } from '@tanstack/solid-query'
import {
  createEffect,
  createMemo,
  Errored,
  For,
  lazy,
  Loading,
  Show,
} from 'solid-js'
import { scoped } from '../data/cache'
import { client } from '../data/client'
import { look, setLook } from '../data/look'
import { isTester } from '../data/permissions'
import { useNarrow, useSmall } from '../data/narrow'
import { session } from '../data/session'
import { standsAlone } from '../data/opening'
import { Failing } from '../kit/failing'
import { onScreen, tabTitle } from '../kit/on-screen'
import { Pending } from '../kit/pending'
import { Drawing } from '../kit/drawing'
import {
  isHere,
  listsApps,
  placesFor,
  settingsFor,
  WALL,
  type Place,
} from './places'
import { PLACE_ICONS } from './place-icons'
import { Instance, Mark, Wordmark } from './wordmark'

const demo = import.meta.env.VITE_DEMO_MODE === 'true'

const Search = lazy(() =>
  import('./search').then((module) => ({ default: module.Search })),
)
const BuildsCount = lazy(() => import('./builds-count'))
const Bell = lazy(() => import('./bell'))
const ApprovalsCount = lazy(() => import('./approvals-count'))
const SideLists = lazy(() => import('./side-lists'))
const PlacesMenu = lazy(() => import('./places-menu'))
const Crumbs = lazy(() => import('./crumbs'))
const PinHere = lazy(() => import('./pin-here'))
const SideChoices = lazy(() => import('./side-choices'))
const Oores = lazy(() => import('./oores'))
const Person = lazy(() => import('./person'))
const SideToggle = lazy(() => import('./side-toggle'))
const Frame = lazy(() => import('./frame'))
const Blocked = lazy(() => import('./frame'), { export: 'Blocked' })
const RoutingProgress = lazy(() => import('./frame'), {
  export: 'RoutingProgress',
})
const Failed = lazy(() => import('./frame'), { export: 'Failed' })
const SettingsGroup = lazy(() => import('./settings-group'))
const Barred = lazy(() => import('./frame'), { export: 'Barred' })

export function Shell(props: { children: JSX.Element }) {
  const me = useQuery(() => scoped(getMeOptions({ client: client() })))
  /** Read only once it is there: a refused read would end the whole page. */
  const user = () => (me.dataUpdatedAt > 0 ? me.data?.user : undefined)
  // The page on screen stays until the next one has its answer; this says
  // the click was heard.
  const routing = useIsRouting()
  const location = useLocation()
  // Signing in and first setup stand alone, without the sidebar.
  const alone = () => standsAlone(location.pathname)
  // The office wall is read from across the room: large, and no sidebar.
  const wall = () => location.pathname === WALL.href

  const narrow = useNarrow()
  const small = useSmall()
  /** Shut to icons. A small window starts so, and has its own choice. */
  const shut = () => (small() ? look().slim : look().shut)
  const turn = () => setLook(small() ? { slim: !shut() } : { shut: !shut() })
  /** A settings page this role has no use for says so, whatever it asks. */
  const opens = (role: UserRole) =>
    settingsFor(role).some((place) => location.pathname.startsWith(place.href))
  const barred = () => {
    const role = session().role
    return role !== undefined && opens('owner') && !opens(role)
  }

  createEffect(
    () => tabTitle(onScreen()),
    (title) => {
      document.title = title
    },
  )

  // The demo answers every request in the browser and has no event stream.
  // The stream's code arrives after the first paint; it is not needed for it.
  const token = createMemo(() => session().token)
  createEffect(token, (next) => {
    if (!next || demo) return undefined
    let stop: (() => void) | undefined
    let left = false
    void import('../data/live').then((live) => {
      if (!left) stop = live.followLiveEvents()
    })
    return () => {
      left = true
      stop?.()
    }
  })

  const framed = () => !alone() && !wall()
  return (
    <div
      class={[
        'app',
        { alone: alone(), wall: wall(), shut: framed() && shut() },
      ]}
    >
      <Loading>
        <Frame />
      </Loading>
      <Show
        when={framed()}
        fallback={
          <header class="top">
            <Show when={wall()} fallback={<Wordmark />}>
              <a href="/" aria-label="Oore home">
                <Wordmark />
              </a>
            </Show>
          </header>
        }
      >
        <Show when={!narrow()}>
          <Side user={user()} unknown={me.isError && !user()} shut={shut()} />
        </Show>
      </Show>
      <main class="main">
        <Loading>
          <Show when={routing()}>
            <RoutingProgress />
          </Show>
        </Loading>
        <Show when={framed()}>
          <TopBar narrow={narrow()} shut={shut()} onTurn={turn} />
        </Show>
        <Loading>
          <Show when={!alone()}>
            <Blocked />
          </Show>
        </Loading>
        <div class="stage">
          <Errored
            fallback={(cause, reset) => (
              <Loading>
                <Failed cause={cause()} onRetry={reset} />
              </Loading>
            )}
          >
            <Failing value={Failed}>
              <Loading fallback={<Pending path={location.pathname} />}>
                <Show when={!barred()} fallback={<Barred />}>
                  {props.children}
                </Show>
              </Loading>
            </Failing>
          </Errored>
        </div>
      </main>
      <Show when={narrow() && framed()}>
        <TabBar />
      </Show>
    </div>
  )
}

/** What stands beside a place's name: how much of it goes on, or waits. */
function Waiting(props: { place: Place }) {
  return (
    <Errored fallback={() => undefined}>
      <Loading>
        {/* A tester's list holds finished builds only. */}
        <Show
          when={props.place.href === '/builds' && !isTester(session().role)}
        >
          <BuildsCount />
        </Show>
        <Show when={props.place.href === '/approvals'}>
          <ApprovalsCount />
        </Show>
      </Loading>
    </Errored>
  )
}

function PlaceLink(props: { place: Place; named?: boolean }) {
  const location = useLocation()
  const on = () => isHere(location.pathname, props.place.href)
  return (
    <a
      href={props.place.href}
      class={['nav', { on: on() }]}
      aria-current={on() ? 'page' : undefined}
      title={props.named ? props.place.title : undefined}
    >
      <Drawing d={PLACE_ICONS.get(props.place.href) ?? ''} />
      <span class="nm">{props.place.title}</span>
      <Waiting place={props.place} />
    </a>
  )
}

function TopBar(props: { narrow: boolean; shut: boolean; onTurn: () => void }) {
  const location = useLocation()
  /** Beside the way here there is room for the mark alone. */
  const inside = () => location.pathname.lastIndexOf('/') > 0
  return (
    <header class="topbar">
      <Show
        when={props.narrow}
        fallback={
          <Loading fallback={<span class="btn q icon" />}>
            <SideToggle open={!props.shut} onToggle={props.onTurn} />
          </Loading>
        }
      >
        <a href="/" class="home" aria-label="Oore home">
          <Show when={inside()} fallback={<Wordmark />}>
            <Mark />
          </Show>
        </a>
      </Show>
      <Loading>
        <Crumbs />
        <PinHere />
      </Loading>
      <div class="end">
        <Errored fallback={() => undefined}>
          <Loading fallback={<span class="btn q icon" />}>
            <Show when={!isTester(session().role)}>
              <Bell />
            </Show>
          </Loading>
        </Errored>
        <Loading fallback={<span class="btn find" aria-hidden="true" />}>
          <Search />
        </Loading>
      </div>
    </header>
  )
}

const APPS = '/apps'

function Side(props: {
  user?: User
  /** Who is signed in could not be read. They can still sign out. */
  unknown: boolean
  shut: boolean
}) {
  const role = createMemo(() => session().role)
  /** The apps have a list of their own, or a place among the others. */
  const places = createMemo(() =>
    placesFor(role()).filter(
      (place) => place.href !== APPS || !listsApps(role()),
    ),
  )
  const apps = () => placesFor(role()).find((place) => place.href === APPS)
  return (
    <aside class="side" aria-label="Sidebar">
      <div class="side-head">
        <Loading fallback={<Instance />}>
          <Oores named={props.shut} />
        </Loading>
      </div>
      <div class="side-body">
        <nav aria-label="Main">
          <div class="keeps">
            <span class="nav-title">Workspace</span>
            <Loading>
              <Show when={!isTester(role())}>
                <SideChoices />
              </Show>
            </Loading>
          </div>
          <For each={places()} keyed={(place) => place.href}>
            {(place) => <PlaceLink place={place()} named={props.shut} />}
          </For>
        </nav>
        <Errored
          fallback={() => (
            // Without its list there is still a way to the apps.
            <Show when={listsApps(role()) && apps()}>
              {(place) => <PlaceLink place={place()} named={props.shut} />}
            </Show>
          )}
        >
          <Loading>
            <SideLists />
          </Loading>
        </Errored>
        <Show when={settingsFor(role()).length > 0}>
          <Loading>
            <SettingsGroup named={props.shut} />
          </Loading>
        </Show>
      </div>
      <div class="side-foot">
        <Loading fallback={<span class="who-btn" />}>
          <Show
            when={props.user ?? props.unknown}
            fallback={<span class="who-btn" />}
          >
            <Person user={props.user} named={props.shut} />
          </Show>
        </Loading>
      </div>
    </aside>
  )
}

/** The places a phone has under the thumb; the rest are behind "More". */
const TABS = new Set(['/', '/apps', '/builds', '/releases'])

function TabBar() {
  const role = createMemo(() => session().role)
  const places = createMemo(() => placesFor(role()))
  const rest = createMemo(() =>
    places().filter((place) => !TABS.has(place.href)),
  )
  return (
    <nav class="tabbar" aria-label="Main">
      <For
        each={places().filter((place) => TABS.has(place.href))}
        keyed={(place) => place.href}
      >
        {(place) => <PlaceLink place={place()} />}
      </For>
      <Loading>
        <PlacesMenu places={rest()} />
      </Loading>
    </nav>
  )
}
