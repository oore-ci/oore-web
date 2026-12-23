// The frame every screen sits in: the sidebar on the left, tabs at the foot of
// a phone, and over the page the one Notice for a state that blocks the app.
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
import { isTester } from '../data/permissions'
import { look } from '../data/look'
import { useNarrow } from '../data/narrow'
import { session } from '../data/session'
import { signInHref, standsAlone } from '../data/opening'
import type { Blocker } from '../kit/notice'
import { Failing } from '../kit/failing'
import { onScreen, tabTitle } from '../kit/on-screen'
import { Pending } from '../kit/pending'
import { Icon, type IconName } from '../kit/icon'
import { placesFor, settingsFor, WALL, type Place } from './places'
import { Wordmark } from './wordmark'

const demo = import.meta.env.VITE_DEMO_MODE === 'true'

const Search = lazy(() =>
  import('./search').then((module) => ({ default: module.Search })),
)
const NeedsCount = lazy(() => import('./needs-count'))
const ApprovalsCount = lazy(() => import('./approvals-count'))
const SideLists = lazy(() => import('./side-lists'))
const PlacesMenu = lazy(() => import('./places-menu'))
const Me = lazy(() => import('./me'))
const RoutingProgress = lazy(() => import('./routing-progress'))
const Failed = lazy(() =>
  import('./failed').then((module) => ({ default: module.Failed })),
)
const SettingsList = lazy(() => import('./settings-list'))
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
  const inSettings = () => location.pathname.startsWith('/settings/')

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

  return (
    <div class={['app', { alone: alone(), wall: wall() }]}>
      <Show
        when={!alone() && !wall()}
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
        <Show when={!narrow()} fallback={<PhoneBar />}>
          <Side user={me.data?.user} />
        </Show>
      </Show>
      <main class="main">
        <Loading>
          <Show when={routing()}>
            <RoutingProgress />
          </Show>
        </Loading>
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
          <div class={['stage', { settling: inSettings() && !barred() }]}>
            <Show when={inSettings() && !barred()}>
              <Loading fallback={<nav class="settings" />}>
                <SettingsList />
              </Loading>
            </Show>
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
      <Show when={narrow() && !alone() && !wall()}>
        <TabBar />
      </Show>
    </div>
  )
}

/** What stands beside a place's name: how much of it waits for someone. */
function Waiting(props: { place: Place }) {
  return (
    <Errored fallback={() => undefined}>
      <Loading>
        <Show when={props.place.href === '/' && !isTester(session().role)}>
          <NeedsCount />
        </Show>
        <Show when={props.place.href === '/approvals'}>
          <ApprovalsCount />
        </Show>
      </Loading>
    </Errored>
  )
}

/** The drawing each place has in the sidebar and in a phone's tabs. */
const ICONS = new Map<string, IconName>([
  ['/', 'inbox'],
  ['/apps', 'apps'],
  ['/builds', 'builds'],
  ['/releases', 'releases'],
  ['/approvals', 'approvals'],
  ['/insights', 'insights'],
])

/** The inbox opens things beside itself, under an address of its own. */
const isHere = (path: string, href: string) =>
  href === '/'
    ? path === '/' || path.startsWith('/inbox/')
    : path === href || path.startsWith(`${href}/`)

function PlaceLink(props: { place: Place }) {
  const location = useLocation()
  const on = () => isHere(location.pathname, props.place.href)
  return (
    <a
      href={props.place.href}
      class={['nav', { on: on() }]}
      aria-current={on() ? 'page' : undefined}
      title={props.place.title}
    >
      <Icon name={ICONS.get(props.place.href) ?? 'more'} />
      <span class="nm">{props.place.title}</span>
      <Waiting place={props.place} />
    </a>
  )
}

function Find() {
  return (
    <Loading fallback={<span class="find" aria-hidden="true" />}>
      <Search />
    </Loading>
  )
}

function PhoneBar() {
  return (
    <header class="top">
      <a href="/" aria-label="Oore home">
        <Wordmark />
      </a>
      <Find />
    </header>
  )
}

function Side(props: { user?: User }) {
  const location = useLocation()
  const role = createMemo(() => session().role)
  const settings = createMemo(() => settingsFor(role())[0])
  const places = createMemo(() =>
    // The apps have a list of their own below, which leads there.
    placesFor(role()).filter(
      (place) => place.href !== '/apps' || !look().apps || isTester(role()),
    ),
  )
  const name = () => props.user?.display_name?.trim() || props.user?.email
  return (
    <aside class="side">
      <div class="strip">
        <a href="/" class="home" aria-label="Oore home">
          <Wordmark />
        </a>
        <Find />
      </div>
      <div class="side-body">
        <nav aria-label="Main">
          <For each={places()} keyed={(place) => place.href}>
            {(place) => <PlaceLink place={place()} />}
          </For>
        </nav>
        <Errored fallback={() => undefined}>
          <Loading>
            <SideLists />
          </Loading>
        </Errored>
      </div>
      <div class="side-foot">
        <Show when={settings()}>
          {(first) => (
            <a
              href={first().href}
              class={[
                'nav',
                { on: location.pathname.startsWith('/settings/') },
              ]}
              title="Settings"
            >
              <Icon name="settings" />
              <span class="nm">Settings</span>
            </a>
          )}
        </Show>
        <a
          class={['nav', { on: location.pathname === '/account' }]}
          href="/account"
          title="Account"
        >
          <Errored fallback={() => undefined}>
            <Loading fallback={<span class="face" />}>
              <Show when={props.user} fallback={<span class="face" />}>
                {(user) => <Me user={user()} />}
              </Show>
            </Loading>
          </Errored>
          <span class="nm">{name() ?? 'Account'}</span>
        </a>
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
