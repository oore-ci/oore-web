// The sidebar's own lists: what a person pinned, their apps with how each is
// doing, and the machines that build. It follows the first paint, and asks
// the questions the inbox asks, so the two never disagree.
import type { Runner } from '@oore/client/models'
import { listRunnersOptions } from '@oore/client/solid-query'
import { useLocation } from '@solidjs/router'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, For, Show } from 'solid-js'
import { answer } from '../data/answer'
import { isGoing } from '../data/builds'
import { optional, when } from '../data/cache'
import { client } from '../data/client'
import { links } from '../data/links'
import { look } from '../data/look'
import { can, isTester } from '../data/permissions'
import { pins } from '../data/pins'
import { ALL_RUNNERS, standsAt } from '../data/runners'
import { session } from '../data/session'
import { homeQueries, useNeeds } from '../data/use-needs'
import { Cover } from '../kit/cover'
import { Icon } from '../kit/icon'

const MOST_APPS = 8
const MOST_MACHINES = 5
const APP = /^\/apps\/([^/?]+)$/

function Apps() {
  const location = useLocation()
  const home = homeQueries(false)
  const needs = useNeeds(home)
  /** The apps a person pinned first, then the ones built last. */
  const apps = createMemo(() => {
    const kept = pins().map((place) => APP.exec(place.href)?.[1])
    const rank = (id: string) =>
      kept.includes(id) ? kept.indexOf(id) : MOST_APPS
    return (home.projects.data?.projects ?? [])
      .filter((app) => app.last_build_at || kept.includes(app.id))
      .toSorted(
        (a, b) =>
          rank(a.id) - rank(b.id) ||
          (b.last_build_at ?? 0) - (a.last_build_at ?? 0),
      )
      .slice(0, MOST_APPS)
  })
  const tone = (id: string) => {
    const own = needs().filter((need) => need.app?.id === id)
    if (own.some((need) => need.is === 'bad')) return 'bad'
    if (own.length > 0) return 'need'
    const builds = answer(home.builds)?.builds ?? []
    return builds.some((build) => build.project_id === id && isGoing(build))
      ? 'run'
      : undefined
  }
  const rest = () => (home.projects.data?.total ?? 0) - apps().length
  return (
    <Show
      when={apps().length > 0}
      fallback={
        <nav aria-label="Apps">
          <a class="nav" href={links.apps()} title="Apps">
            <Icon name="apps" />
            <span class="nm">Apps</span>
          </a>
        </nav>
      }
    >
      <nav aria-label="Apps">
        <a class="side-title" href={links.apps()}>
          Apps
        </a>
        <For each={apps()} keyed={(app) => app.id}>
          {(app) => {
            const href = () => links.app(app().id)
            return (
              <a
                class={[
                  'nav',
                  {
                    on:
                      location.pathname === href() ||
                      location.pathname.startsWith(`${href()}/`),
                  },
                ]}
                href={href()}
                title={app().name}
              >
                <Cover app={{ id: app().id, name: app().name }} size="s" />
                <span class="nm">{app().name}</span>
                <Show when={tone(app().id)}>
                  {(is) => <span class={['spot', is()]} />}
                </Show>
              </a>
            )
          }}
        </For>
        <Show when={rest() > 0}>
          <a class="nav more" href={links.apps()} title="All apps">
            <Icon name="more" />
            <span class="nm">{rest()} more</span>
          </a>
        </Show>
      </nav>
    </Show>
  )
}

/** A pinned app leads the list of apps, where there is one. */
const listsApps = () => look().apps && !isTester(session().role)

function Pinned() {
  const places = () =>
    pins().filter((place) => !listsApps() || !APP.test(place.href))
  return (
    <Show when={places().length > 0}>
      <nav class="pinned" aria-label="Pinned">
        <span class="side-title">Pinned</span>
        <For each={places()} keyed={(place) => place.href}>
          {(place) => (
            <a class="nav" href={place().href} title={place().of}>
              <Icon name="pin" />
              <span class="nm">{place().title}</span>
            </a>
          )}
        </For>
      </nav>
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
    sees() && listed.isSuccess ? (answer(listed)?.runners ?? []) : []
  return (
    <Show when={runners().length > 0}>
      <nav class="machines" aria-label="Machines">
        <a class="side-title" href={links.runners()}>
          Machines
        </a>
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
              <Icon name="machine" />
              <span class="nm">{runner().name}</span>
              <Machine runner={runner()} />
            </a>
          )}
        </For>
      </nav>
    </Show>
  )
}

export default function SideLists() {
  return (
    <Show when={!isTester(session().role)} fallback={<Pinned />}>
      <Pinned />
      <Show when={listsApps()}>
        <Apps />
      </Show>
      <Show when={look().machines}>
        <Machines />
      </Show>
    </Show>
  )
}
