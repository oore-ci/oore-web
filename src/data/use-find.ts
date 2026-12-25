// What the command bar can reach by name: apps, pipelines, builds, releases,
// people and machines. It reads the answers other pages already hold, and
// asks the daemon only for builds that are not among them.
import type { Build, Project, Release } from '@oore/client/models'
import { listBuildsOptions, listRunnersOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createEffect, createMemo, createSignal } from 'solid-js'
import { answer } from './answer'
import { listState } from './builds'
import { optional, when } from './cache'
import { client } from './client'
import type { Found } from './find'
import { links } from './links'
import { buildsIn, can, seesEveryApp } from './permissions'
import { nameAct, offered, type Offer } from './release-decisions'
import { destination, releaseDial, stateLabel, versionLabel } from './releases'
import { ALL_RUNNERS, standsAt } from './runners'
import { session } from './session'
import { useEveryApp } from './use-every-app'
import { useEveryUser } from './use-every-user'
import { useEveryRelease } from './use-needs'
import { userName, userRole } from './users'
import { nowSeconds } from './time'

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
      build.version_name,
    ]
      .filter(Boolean)
      .join(' '),
    is: listState(build),
    href: links.build(build.id),
  }
}

/** An app whose pipelines build for something, so that it has one to run. */
const runs = (app: Project): boolean => app.platforms.length > 0
/** An app a person only watches is not theirs to run. */
const theirs = (app: Project): boolean => buildsIn(app.current_user_role)

const runApp = (app: Pick<Project, 'id' | 'name'>): Found => ({
  id: `run-app:${app.id}`,
  title: `Run ${app.name}`,
  app: { id: app.id, name: app.name },
  also: 'build start trigger',
  href: links.run(app.id),
})

/** What people come to do to a release by name, in the words they use. */
const DECIDED: ReadonlyArray<Offer> = [
  'approve',
  'release_now',
  'resubmit',
  'raise',
  'resume',
  'pause',
  'halt',
]

/** The same as its own page offers: some of what the daemon allows cannot work. */
function decisions(release: Release): Array<Offer> {
  const { lead, beside, rest } = offered(release)
  const all = new Set([lead, beside, ...rest])
  return DECIDED.filter((act) => all.has(act))
}

const releaseName = (release: Release): string =>
  `${release.project_name ?? 'App'} ${versionLabel(release)}`

export function useFind(typed: () => string) {
  const apps = useEveryApp()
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

  // Asked for once there is something to look for.
  const looking = createMemo<boolean>(
    (prev) => prev === true || typed().trim() !== '',
  )
  const people = useEveryUser(() => looking() && seesEveryApp(session().role))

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
  const everyApp = createMemo(() => (apps.isSuccess ? apps.data.projects : []))
  const appsFound = createMemo((): Array<Found> =>
    everyApp().map((app) => ({
      id: `app:${app.id}`,
      title: app.name,
      app: { id: app.id, name: app.name },
      of: app.repository_full_name,
      href: links.app(app.id),
    })),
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
  /**
   * Pipelines that built lately, each with its Run build sheet open: those of
   * followed apps first, then the ones that built last. An app that did not
   * build lately opens the sheet that asks for the pipeline.
   */
  const runsFound = createMemo((): Array<Found> => {
    if (!can(session().role, 'builds:write')) return []
    const lately = new Map<string, Array<Found>>()
    const seen = new Set<string>()
    for (const { pipeline_id: id, project_id: app, context } of known()) {
      if (!context?.project_name || !context.pipeline_name || seen.has(id)) {
        continue
      }
      seen.add(id)
      const its = lately.get(app) ?? []
      its.push({
        id: `run:${id}`,
        title: `Run ${context.project_name} ${context.pipeline_name}`,
        app: { id: app, name: context.project_name },
        also: 'build start trigger',
        href: links.runPipeline(app, id),
      })
      lately.set(app, its)
    }
    const byApp = everyApp()
      .filter(theirs)
      .flatMap((app) => lately.get(app.id) ?? (runs(app) ? [runApp(app)] : []))
    return apps.isSuccess ? byApp : [...lately.values()].flat()
  })
  /** The same for each app, for a pipeline that did not build lately. */
  const runAnyFound = createMemo((): Array<Found> => {
    if (!can(session().role, 'builds:write')) return []
    const listed = new Set(runsFound().map((item) => item.id))
    return everyApp()
      .filter(theirs)
      .map((app) =>
        runs(app)
          ? runApp(app)
          : {
              ...runApp(app),
              title: app.name,
              also: 'run',
              of: 'No pipeline yet',
              href: links.addPipeline(app.id),
            },
      )
      .filter((item) => !listed.has(item.id))
  })
  const releasesFound = createMemo((): Array<Found> =>
    released.isSuccess
      ? (answer(released)?.releases ?? []).map((release) => ({
          id: `release:${release.id}`,
          title: releaseName(release),
          of: `${destination(release)} · ${stateLabel(release, nowSeconds())}`,
          also:
            release.state === 'complete' && release.track !== 'production'
              ? 'release promote'
              : 'release',
          is: releaseDial(release, nowSeconds()),
          href: links.release(release.id),
        }))
      : [],
  )
  /** What a release allows now. It opens the release and does nothing itself. */
  const releaseActsFound = createMemo((): Array<Found> =>
    released.isSuccess
      ? (answer(released)?.releases ?? []).flatMap((release) =>
          decisions(release).map((act) => ({
            id: `${act}:${release.id}`,
            title: nameAct(release, act),
            of: destination(release),
            also: act === 'halt' ? 'stop' : undefined,
            href: links.release(release.id),
          })),
        )
      : [],
  )
  const peopleFound = createMemo((): Array<Found> =>
    looking() && people.isSuccess
      ? (answer(people)?.users ?? []).map((user) => ({
          id: `person:${user.id}`,
          title: userName(user),
          face: userName(user),
          of: userRole(user),
          also: `${user.email} person user`,
          href: links.user(user.id),
        }))
      : [],
  )
  const machinesFound = createMemo((): Array<Found> =>
    machines.isSuccess
      ? (answer(machines)?.runners ?? []).map((runner) => ({
          id: `machine:${runner.id}`,
          title: runner.name,
          of: standsAt(runner),
          also: 'machine runner',
          href: links.runner(runner.id),
        }))
      : [],
  )
  return {
    /** Whether the apps are here, on their way, or did not load. */
    standing: () =>
      apps.isSuccess ? 'here' : apps.isError ? 'failed' : 'coming',
    people: peopleFound,
    releaseActs: releaseActsFound,
    runAny: runAnyFound,
    machines: machinesFound,
    apps: appsFound,
    pipelines: pipelinesFound,
    runs: runsFound,
    builds: buildsFound,
    askedBuilds: askedFound,
    releases: releasesFound,
  }
}
