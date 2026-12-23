// What the command bar can reach by name: apps, pipelines, builds and
// releases. It reads the answers other pages already hold, and asks the
// daemon only for builds that are not among them.
import type { Build } from '@oore/client/models'
import {
  listBuildsOptions,
  listProjectsOptions,
  listRunnersOptions,
} from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createEffect, createMemo, createSignal } from 'solid-js'
import { answer } from './answer'
import { listState } from './builds'
import { optional, when } from './cache'
import { client } from './client'
import type { Found } from './find'
import { links } from './links'
import { can } from './permissions'
import { destination, releaseDial, stateLabel, versionLabel } from './releases'
import { ALL_RUNNERS, standsAt } from './runners'
import { session } from './session'
import { useEveryRelease } from './use-needs'

const APPS = 200
const KNOWN_BUILDS = 200
const ASKED_BUILDS = 20
/** Long enough that a word typed in one go is asked for once. */
const PAUSE_MS = 180

function buildFound(build: Build): Found {
  const title = build.commit_title ?? build.context?.pipeline_name ?? ''
  return {
    id: `build:${build.id}`,
    title: `#${build.build_number} ${title}`.trim(),
    of: build.context?.project_name,
    also: [
      'build',
      build.branch,
      build.commit_sha,
      build.commit_author,
      build.status,
    ]
      .filter(Boolean)
      .join(' '),
    is: listState(build),
    href: links.build(build.id),
  }
}

export function useFind(typed: () => string) {
  const apps = useQuery(() =>
    optional(listProjectsOptions({ client: client(), query: { limit: APPS } })),
  )
  const recent = useQuery(() =>
    optional(
      listBuildsOptions({ client: client(), query: { limit: KNOWN_BUILDS } }),
    ),
  )
  const released = useEveryRelease()
  const machines = useQuery(() =>
    when(
      optional(listRunnersOptions({ client: client(), query: ALL_RUNNERS })),
      can(session().role, 'runners:read'),
    ),
  )

  const [paused, setPaused] = createSignal('')
  createEffect(
    () => typed().trim(),
    (query) => {
      const timer = setTimeout(() => setPaused(query), PAUSE_MS)
      return () => clearTimeout(timer)
    },
  )
  const asked = useQuery(() =>
    when(
      optional(
        listBuildsOptions({
          client: client(),
          query: { q: paused(), limit: ASKED_BUILDS },
        }),
      ),
      paused() !== '',
    ),
  )

  // An answer on its way must not hold the bar back, so each is read only
  // once it is here.
  const appsFound = createMemo((): Array<Found> =>
    apps.isSuccess
      ? (answer(apps)?.projects ?? []).map((app) => ({
          id: `app:${app.id}`,
          title: app.name,
          app: { id: app.id, name: app.name },
          of: app.repository_full_name,
          href: links.app(app.id),
        }))
      : [],
  )
  const known = createMemo(() =>
    recent.isSuccess ? (answer(recent)?.builds ?? []) : [],
  )
  const buildsFound = createMemo((): Array<Found> => known().map(buildFound))
  /** Builds the daemon matched; it can look further back than this page. */
  const askedFound = createMemo((): Array<Found> =>
    paused() !== '' && asked.isSuccess
      ? (answer(asked)?.builds ?? []).map(buildFound)
      : [],
  )
  /** Pipelines that built lately. The rest are one step away, in their app. */
  const pipelinesFound = createMemo((): Array<Found> => {
    const found = new Map<string, Found>()
    for (const build of known()) {
      const name = build.context?.pipeline_name
      if (!name || found.has(build.pipeline_id)) continue
      found.set(build.pipeline_id, {
        id: `pipeline:${build.pipeline_id}`,
        title: name,
        of: build.context?.project_name,
        also: 'pipeline',
        href: links.pipeline(build.project_id, build.pipeline_id),
      })
    }
    return [...found.values()]
  })
  /** A pipeline that built lately, with its Run build sheet open. */
  const runsFound = createMemo((): Array<Found> => {
    if (!can(session().role, 'builds:write')) return []
    const found = new Map<string, Found>()
    for (const { pipeline_id: id, project_id: app, context } of known()) {
      if (!context?.project_name || !context.pipeline_name || found.has(id)) {
        continue
      }
      found.set(id, {
        id: `run:${id}`,
        title: `Run ${context.project_name} ${context.pipeline_name}`,
        app: { id: app, name: context.project_name },
        also: 'build start',
        href: links.runPipeline(app, id),
      })
    }
    return [...found.values()]
  })
  const releasesFound = createMemo((): Array<Found> =>
    released.isSuccess
      ? (answer(released)?.releases ?? []).map((release) => ({
          id: `release:${release.id}`,
          title: `${release.project_name ?? 'App'} ${versionLabel(release)}`,
          of: `${destination(release)} · ${stateLabel(release)}`,
          also: 'release',
          is: releaseDial(release),
          href: links.release(release.id),
        }))
      : [],
  )
  const machinesFound = createMemo((): Array<Found> =>
    machines.isSuccess
      ? (answer(machines)?.runners ?? []).map((runner) => ({
          id: `machine:${runner.id}`,
          title: runner.name,
          of: standsAt(runner),
          also: 'machine runner mac',
          href: links.runner(runner.id),
        }))
      : [],
  )
  return {
    machines: machinesFound,
    apps: appsFound,
    pipelines: pipelinesFound,
    runs: runsFound,
    builds: buildsFound,
    askedBuilds: askedFound,
    releases: releasesFound,
  }
}
