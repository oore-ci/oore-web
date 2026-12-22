// The frame every screen sits in: a bar across the top, tabs at the foot of a
// phone, and above the page the one Notice for a state that blocks the app.
import { isOoreApiError } from '@oore/client/client'
import type { User } from '@oore/client/models'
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
import { session } from '../data/session'
import { signInHref, standsAlone } from '../data/opening'
import type { Blocker } from '../kit/notice'
import { onScreen, tabTitle } from '../kit/on-screen'
import { Pending } from '../kit/pending'
import { Icon, type IconName } from '../kit/icon'
import { useNarrow } from './narrow'
import { placesFor, settingsFor, WALL, type Place } from './places'
import { Wordmark } from './wordmark'

const demo = import.meta.env.VITE_DEMO_MODE === 'true'

const Search = lazy(() =>
  import('./search').then((module) => ({ default: module.Search })),
)
const NeedsCount = lazy(() => import('./needs-count'))
const ApprovalsCount = lazy(() => import('./approvals-count'))
const Pins = lazy(() => import('./pins'))
const PlacesMenu = lazy(() => import('./places-menu'))
const Me = lazy(() => import('./me'))
const RoutingProgress = lazy(() => import('./routing-progress'))
const Failed = lazy(() =>
  import('./failed').then((module) => ({ default: module.Failed })),
)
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
  // Signing in and first setup stand alone, without the bar.
  const alone = () => standsAlone(location.pathname)
  // The office wall is read from across the room: large, and no bar.
  const wall = () => location.pathname === WALL.href

  const narrow = useNarrow()
  const inSettings = () => location.pathname.startsWith('/settings/')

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
        <Bar user={me.data?.user} narrow={narrow()} />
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
          <div class={{ 'with-side': inSettings() }}>
            <Show when={inSettings()}>
              <SettingsList />
            </Show>
            <Loading fallback={<Pending />}>{props.children}</Loading>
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

function Bar(props: { user?: User; narrow: boolean }) {
  const role = createMemo(() => session().role)
  const places = createMemo(() => placesFor(role()))
  const settings = createMemo(() => settingsFor(role()))
  return (
    <header class="top">
      <a href="/" aria-label="Oore home">
        <Wordmark />
      </a>
      <Show when={!props.narrow}>
        <nav class="nav" aria-label="Main">
          <For each={places()} keyed={(place) => place.href}>
            {(place) => (
              <a href={place().href}>
                {place().title}
                <Waiting place={place()} />
              </a>
            )}
          </For>
          <Show when={settings()[0]}>
            {(first) => (
              <Loading
                fallback={
                  <a href={first().href}>
                    Settings <Icon name="down" />
                  </a>
                }
              >
                <PlacesMenu title="Settings" places={settings()} />
              </Loading>
            )}
          </Show>
        </nav>
        <Loading>
          <Pins />
        </Loading>
      </Show>
      <Loading fallback={<span class="find" aria-hidden="true" />}>
        <Search />
      </Loading>
      <a class="me" href="/account" aria-label="Account">
        <Errored fallback={() => undefined}>
          <Loading>
            <Show when={props.user}>{(user) => <Me user={user()} />}</Show>
          </Loading>
        </Errored>
      </a>
    </header>
  )
}

/** Every settings page, one click from any other. */
function SettingsList() {
  const settings = createMemo(() => settingsFor(session().role))
  return (
    <nav class="settings" aria-label="Settings">
      <For each={settings()} keyed={(place) => place.href}>
        {(place) => <a href={place().href}>{place().title}</a>}
      </For>
    </nav>
  )
}

/** The places a phone has under the thumb; the rest are behind "More". */
const TABS = new Map<string, IconName>([
  ['/', 'home'],
  ['/builds', 'builds'],
  ['/releases', 'releases'],
  ['/approvals', 'approvals'],
])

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
        {(place) => (
          <a href={place().href}>
            <Icon name={TABS.get(place().href) ?? 'more'} />
            {place().title}
            <Waiting place={place()} />
          </a>
        )}
      </For>
      <Loading>
        <PlacesMenu title="More" icon="more" places={rest()} />
      </Loading>
    </nav>
  )
}
