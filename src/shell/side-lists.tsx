// The sidebar's own lists: what a person pinned, their apps with how each is
// doing, and the machines that build. It follows the first paint, and asks
// the questions Home asks, so the two never disagree.
import type { Project, Runner } from '@oore/client/models'
import { listRunnersOptions } from '@oore/client/solid-query'
import { useLocation } from '@solidjs/router'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, For, Show } from 'solid-js'
import { answer, known } from '../data/answer'
import { BESIDE } from '../data/as-of'
import { isGoing } from '../data/builds'
import { optional, when } from '../data/cache'
import { client } from '../data/client'
import type { KeptPlace } from '../data/kept-places'
import { links } from '../data/links'
import { look } from '../data/look'
import { can, isTester } from '../data/permissions'
import { movePin, pins } from '../data/pins'
import { ALL_RUNNERS, standsAt } from '../data/runners'
import { session } from '../data/session'
import { homeQueries, useNeeds } from '../data/use-needs'
import type { App } from '../kit/cover'
import { Drawing } from '../kit/drawing'
import type { MenuItem } from '../kit/menu'
import { useAppMenu } from '../screens/app-menu'
import { MACHINE_ICON, PLUS_ICON } from './settings-icons'
import { PLACE_ICONS } from './place-icons'
import { listsApps } from './places'
import { SideGroup } from './side-group'
import { dragged, dropAt, SideRow } from './side-row'

/** Pinned apps and the others share the room. */
const MOST_APPS = 7
const FEW_APPS = 3
const MOST_MACHINES = 5
const APP = /^\/apps\/([^/?]+)$/

const appOf = (app: Project): App => ({ id: app.id, name: app.name })

function Apps(props: {
  apps: ReadonlyArray<Project>
  total?: number
  tone: (id: string) => string | undefined
}) {
  const location = useLocation()
  const menu = useAppMenu()
  /** The ones built last, by name, so a build moves none of them. */
  const apps = createMemo(() =>
    props.apps
      .filter(
        (app) => !pins().some((place) => place.href === links.app(app.id)),
      )
      .toSorted((a, b) => (b.last_build_at ?? 0) - (a.last_build_at ?? 0))
      .slice(
        0,
        Math.max(
          FEW_APPS,
          MOST_APPS - pins().filter((place) => APP.test(place.href)).length,
        ),
      )
      .toSorted((a, b) => a.name.localeCompare(b.name)),
  )
  const adds = () => can(session().role, 'projects:write')
  /** The list of all of them. */
  const all = () => location.pathname === links.apps()
  return (
    <SideGroup
      title="Apps"
      acts={
        <Show when={adds()}>
          <a
            class="btn q icon"
            href={`${links.apps()}?add=1`}
            aria-label="Add app"
            title="Add app"
          >
            <Drawing d={PLUS_ICON} />
          </a>
        </Show>
      }
    >
      <For each={apps()} keyed={(app) => app.id}>
        {(app) => (
          <SideRow
            place={{
              title: app().name,
              href: links.app(app().id),
              app: app().id,
            }}
            app={appOf(app())}
            tone={props.tone(app().id)}
            menu={menu(appOf(app()))}
          />
        )}
      </For>
      <a
        class={['nav', { on: all() }]}
        href={links.apps()}
        aria-current={all() ? 'page' : undefined}
        title="All apps"
      >
        <Drawing d={PLACE_ICONS.get(links.apps()) ?? ''} />
        <span class="nm">All apps</span>
        <Show when={props.total}>
          {(total) => <span class="m">{total()}</span>}
        </Show>
      </a>
    </SideGroup>
  )
}

/** What a person pinned, in the order they gave it. */
function Pinned(props: {
  apps: ReadonlyArray<Project>
  tone: (id: string) => string | undefined
}) {
  const appMenu = useAppMenu()
  const appFor = (place: KeptPlace): Project | undefined => {
    const id = place.app ?? APP.exec(place.href)?.[1]
    return props.apps.find((app) =>
      id ? app.id === id : place.of !== undefined && app.name === place.of,
    )
  }
  const moves = (place: KeptPlace): Array<MenuItem> => {
    const all = pins()
    const at = all.findIndex((each) => each.href === place.href)
    const to = (title: string, other: KeptPlace | undefined) =>
      other ? [{ title, onAct: () => movePin(place.href, other.href) }] : []
    return [...to('Move up', all[at - 1]), ...to('Move down', all[at + 1])]
  }
  return (
    <Show when={pins().length > 0 || dragged()}>
      <div
        class={{ onto: dragged() !== undefined }}
        onDragOver={(event) => {
          if (dragged()) event.preventDefault()
        }}
        onDrop={(event) => {
          event.preventDefault()
          dropAt()
        }}
      >
        <SideGroup title="Pinned">
          <For
            each={pins()}
            keyed={(place) => place.href}
            fallback={<span class="nav-title">Drop here to pin</span>}
          >
            {(place) => {
              const app = createMemo(() => appFor(place()))
              const isApp = () => APP.test(place().href)
              return (
                <SideRow
                  place={
                    isApp()
                      ? { ...place(), title: app()?.name ?? place().title }
                      : place()
                  }
                  app={app() && appOf(app()!)}
                  tone={isApp() ? props.tone(app()?.id ?? '') : undefined}
                  menu={[
                    ...moves(place()),
                    ...(isApp() && app() ? appMenu(appOf(app()!)) : []),
                  ]}
                />
              )
            }}
          </For>
        </SideGroup>
      </div>
    </Show>
  )
}

/** Said only of a machine that is not simply free. Building is a dot. */
function Machine(props: { runner: Runner }) {
  const stands = () => standsAt(props.runner)
  const works = () => stands() === 'Building' || stands() === 'Finishing'
  return (
    <Show when={stands() !== 'Free'}>
      <Show when={works()} fallback={<span class="n">{stands()}</span>}>
        <span class="spot run" title={stands()} />
        <span class="sr">{stands()}</span>
      </Show>
    </Show>
  )
}

function Machines() {
  const sees = () => can(session().role, 'runners:read')
  const listed = useQuery(() =>
    when(
      optional(listRunnersOptions({ client: client(), query: ALL_RUNNERS })),
      sees(),
    ),
  )
  const runners = (): Array<Runner> =>
    sees() ? (known(listed)?.runners ?? []) : []
  return (
    <Show when={runners().length > 0}>
      <SideGroup title="Runners">
        <For
          each={runners().slice(0, MOST_MACHINES)}
          keyed={(runner) => runner.id}
        >
          {(runner) => (
            <a
              class="nav"
              href={links.runner(runner().id)}
              title={runner().name}
            >
              <Drawing d={MACHINE_ICON} />
              <span class="nm">{runner().name}</span>
              <Machine runner={runner()} />
            </a>
          )}
        </For>
      </SideGroup>
    </Show>
  )
}

export default function SideLists() {
  const home = homeQueries(false, BESIDE)
  const needs = useNeeds(home)
  const apps = () => answer(home.projects)?.projects ?? []
  const tone = (id: string) => {
    const own = needs().filter((need) => need.app?.id === id)
    if (own.some((need) => need.is === 'bad')) return 'bad'
    if (own.length > 0) return 'need'
    const builds = answer(home.builds)?.builds ?? []
    return builds.some((build) => build.project_id === id && isGoing(build))
      ? 'run'
      : undefined
  }
  return (
    <>
      <Pinned apps={apps()} tone={tone} />
      <Show when={listsApps(session().role)}>
        <Apps apps={apps()} total={answer(home.projects)?.total} tone={tone} />
      </Show>
      <Show when={look().machines && !isTester(session().role)}>
        <Machines />
      </Show>
    </>
  )
}
