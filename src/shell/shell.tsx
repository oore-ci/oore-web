// The frame every screen sits in: the sidebar on the left, the panel with its
// bar beside it, tabs at the foot of a phone, and over the page the one Notice
// for a state that blocks the app.
import { isOoreApiError } from '@oore/client/client'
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
import { signInHref, standsAlone } from '../data/opening'
import type { Blocker } from '../kit/notice'
import { Failing } from '../kit/failing'
import { onScreen, tabTitle } from '../kit/on-screen'
import { Pending } from '../kit/pending'
import { Drawing } from '../kit/drawing'
import { isHere, placesFor, settingsFor, WALL, type Place } from './places'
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
const Oores = lazy(() => import('./oores'))
const Person = lazy(() => import('./person'))
const SideToggle = lazy(() => import('./side-toggle'))
const Scroll = lazy(() => import('./scroll'))
const RoutingProgress = lazy(() => import('./routing-progress'))
const Failed = lazy(() =>
  import('./failed').then((module) => ({ default: module.Failed })),
)
const SettingsGroup = lazy(() => import('./settings-group'))
const Barred = lazy(() => import('./failed'))
const Notice = lazy(() =>
  import('../kit/notice').then((module) => ({ default: module.Notice })),
)

/** Answers a proxy gives when the daemon behind it is not there. */
const GATEWAY_ERRORS = new Set([502, 503, 504])

function isUnreachable(cause: unknown): boolean {
  if (!isOoreApiError(cause)) return true
  return GATEWAY_ERRORS.has(cause.status)
}

export function Shell(props: { children: JSX.Element }) {
  const me = useQuery(() => scoped(getMeOptions({ client: client() })))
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

  const blocker = (): Blocker | undefined => {
    if (!session().token) {
      return {
        is: 'need',
        title: 'Signed out',
        action: {
          verb: 'Sign in',
          href: signInHref(
            `${location.pathname}${location.search}`,
            window.location.origin,
          ),
        },
      }
    }
    // Any other error status still means the daemon answered.
    if (me.isError && isUnreachable(me.error)) {
      return {
        is: 'bad',
        title: `Can't reach ${new URL(session().instance.baseUrl).host}`,
        action: {
          verb: 'Try now',
          pending: me.isFetching,
          onAct: () => void me.refetch(),
        },
      }
    }
    return undefined
  }

  const framed = () => !alone() && !wall()
  return (
    <div
      class={[
        'app',
        { alone: alone(), wall: wall(), shut: framed() && shut() },
      ]}
    >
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
          <Side user={me.data?.user} shut={shut()} />
        </Show>
      </Show>
      <main class="main">
        <Loading>
          <Scroll />
        </Loading>
        <Loading>
          <Show when={routing()}>
            <RoutingProgress />
          </Show>
        </Loading>
        <Show when={framed()}>
          <TopBar narrow={narrow()} shut={shut()} onTurn={turn} />
        </Show>
        <Show when={!alone() && blocker()}>
          {(now) => (
            <Loading>
              <Notice blocker={now()} />
            </Loading>
          )}
        </Show>
        <Errored
          fallback={(cause, reset) => (
            <Loading>
              <Failed cause={cause()} onRetry={reset} />
            </Loading>
          )}
        >
          <div class="stage">
            <Failing value={Failed}>
              <Loading fallback={<Pending />}>
                <Show when={!barred()} fallback={<Barred />}>
                  {props.children}
                </Show>
              </Loading>
            </Failing>
          </div>
        </Errored>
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
        <Show when={props.place.href === '/builds'}>
          <BuildsCount />
        </Show>
        <Show when={props.place.href === '/approvals'}>
          <ApprovalsCount />
        </Show>
      </Loading>
    </Errored>
  )
}

/** The drawing each place has in the sidebar and in a phone's tabs. */
const ICONS = new Map<string, string>([
  ['/', PLACE_ICONS.home],
  ['/apps', PLACE_ICONS.apps],
  ['/builds', PLACE_ICONS.builds],
  ['/releases', PLACE_ICONS.releases],
  ['/approvals', PLACE_ICONS.approvals],
  ['/insights', PLACE_ICONS.insights],
])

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
      <Drawing d={ICONS.get(props.place.href) ?? ''} />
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

function Side(props: { user?: User; shut: boolean }) {
  const role = createMemo(() => session().role)
  const places = createMemo(() => placesFor(role()))
  return (
    <aside class="side">
      <div class="side-head">
        <Loading fallback={<Instance />}>
          <Oores named={props.shut} />
        </Loading>
      </div>
      <div class="side-body">
        <nav aria-label="Main">
          <span class="nav-title">Workspace</span>
          <For each={places()} keyed={(place) => place.href}>
            {(place) => <PlaceLink place={place()} named={props.shut} />}
          </For>
        </nav>
        <Errored fallback={() => undefined}>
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
          <Show when={props.user}>
            {(user) => <Person user={user()} named={props.shut} />}
          </Show>
        </Loading>
      </div>
    </aside>
  )
}

/** The places a phone has under the thumb; the rest are behind "More". */
const TABS = new Set(['/', '/apps', '/builds', '/releases'])

const ACCOUNT: Place = { title: 'Account', href: '/account' }

function TabBar() {
  const role = createMemo(() => session().role)
  const places = createMemo(() => placesFor(role()))
  const rest = createMemo(() => [
    ...places().filter((place) => !TABS.has(place.href)),
    ACCOUNT,
    ...settingsFor(role()),
  ])
  return (
    <nav class="tabbar" aria-label="Main">
      <For
        each={places().filter((place) => TABS.has(place.href))}
        keyed={(place) => place.href}
      >
        {(place) => <PlaceLink place={place()} />}
      </For>
      <Loading>
        <PlacesMenu title="More" icon="more" places={rest()} />
      </Loading>
    </nav>
  )
}
