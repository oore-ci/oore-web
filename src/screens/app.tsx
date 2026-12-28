// One app: what needs someone here, its pipelines and its builds.
import type {
  Build,
  Pipeline,
  ProjectDetailResponse,
  Release,
} from '@oore/client/models'
import {
  getProjectOptions,
  listBuildsOptions,
  listPipelinesOptions,
  listReleasesOptions,
} from '@oore/client/solid-query'
import { useSearchParams } from '@solidjs/router'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, createSignal, For, lazy, onFlush, Show } from 'solid-js'
import { unanswered, answer } from '../data/answer'
import { optional, scoped } from '../data/cache'
import { client } from '../data/client'
import { links } from '../data/links'
import { useAppActions } from '../data/app-actions'
import { pipelineNeeds, withoutApprovals } from '../data/needs'
import { buildsIn, isTester, manages, seesEveryApp } from '../data/permissions'
import { isStopped, movingReleases, releaseState } from '../data/releases'
import { startable } from '../data/run-build'
import { session } from '../data/session'
import { useNeeds } from '../data/use-needs'
import {
  Empty,
  Page,
  Section,
  Tabs,
  type Act,
  type MenuItem,
  type Tab,
  useOverlays,
} from '../kit'
import { AddPipeline } from './add-pipeline'
import { useAppLogo } from './app-logo'
import { Pipelines } from './app-pipelines'
import { AppReleases } from './app-releases'
import { useAppFreeze } from './app-freeze'
import { AppHealth } from './app-health'
import { BuildRow } from './build-row'
import { DetailRoute } from './detail-route'
import { NeedRows } from './need-rows'
import { PublishSteps } from './publish-steps'
import { ReadyToInstall } from './ready-to-install'
import { useReleaseActs } from './release-acts'
import { ReleaseStage } from './release-stage'
import { RunBuild } from './run-build'
import {
  offered,
  pinItem,
  useActionRunner,
  useTabParam,
} from './screen-helpers'
import { joinMeta } from '../data/words'

const AppSettings = lazy(() =>
  import('./app-settings').then((module) => ({ default: module.AppSettings })),
)
const Stores = lazy(() =>
  import('./app-stores').then((module) => ({ default: module.Stores })),
)
const Crashlytics = lazy(() =>
  import('./app-crashlytics').then((module) => ({
    default: module.Crashlytics,
  })),
)
const InstallLinks = lazy(() =>
  import('./install-links').then((module) => ({
    default: module.InstallLinks,
  })),
)
const TesterGroups = lazy(() =>
  import('./tester-groups').then((module) => ({
    default: module.TesterGroups,
  })),
)
const LatestNotes = lazy(() =>
  import('./latest-notes').then((module) => ({ default: module.LatestNotes })),
)
const BuildList = lazy(() =>
  import('./build-list').then((module) => ({ default: module.BuildList })),
)

const RECENT = 6
/** Enough for a strip of each pipeline an app usually has. */
const KNOWN = 100
const RELEASES = 200

function useAppData(id: string) {
  const found = useQuery(() =>
    scoped(getProjectOptions({ client: client(), path: { project_id: id } })),
  )
  const asked = useQuery(() =>
    optional(
      listPipelinesOptions({ client: client(), path: { project_id: id } }),
    ),
  )
  const listed = useQuery(() =>
    optional(
      listReleasesOptions({
        client: client(),
        query: { project_id: id, limit: RELEASES },
      }),
    ),
  )
  const recent = useQuery(() =>
    optional(
      listBuildsOptions({
        client: client(),
        query: { project_id: id, limit: KNOWN },
      }),
    ),
  )
  const data = createMemo(() => {
    const detail = found.data
    return detail
      ? {
          detail,
          pipelines: () => answer(asked)?.pipelines ?? [],
          /** Set when the pipelines did not load. */
          askAgain: () =>
            unanswered(asked) ? () => void asked.refetch() : undefined,
          recent: () => answer(recent)?.builds ?? [],
          releases: () => answer(listed)?.releases ?? [],
        }
      : undefined
  })
  return {
    get data() {
      return data()
    },
  }
}

type AppData = NonNullable<ReturnType<typeof useAppData>['data']>

/** Who may change the app, and have its releases read again. */
const owns = (detail: ProjectDetailResponse) =>
  seesEveryApp(session().role) || manages(detail.current_user_role)

function Overview(props: {
  detail: ProjectDetailResponse
  recent: Array<Build>
  pipelines: Array<Pipeline>
  releases: Array<Release>
  /** What comes next while there is nothing to show: a pipeline, a build. */
  next: Act | undefined
}) {
  const nothing = () => {
    if (props.detail.pipeline_count === 0) return 'No pipelines yet'
    return props.detail.build_count === 0
      ? 'No builds yet'
      : 'Builds did not load'
  }
  const project = () => props.detail.project
  const everyNeed = useNeeds()
  const needs = () => [
    ...withoutApprovals(everyNeed()).filter(
      (need) => need.app?.id === project().id,
    ),
    ...pipelineNeeds(props.pipelines),
  ]
  const platforms = () => [
    ...new Set(
      props.pipelines.flatMap((each) => each.execution_config.platforms),
    ),
  ]
  /** A build comes first; after a release there is nothing left to set up. */
  const publishes = () =>
    owns(props.detail) &&
    props.releases.length === 0 &&
    props.recent.some((build) => build.status === 'succeeded')
  const acts = useReleaseActs()
  /** Who reads what needs attention has the stopped ones there. */
  const moving = createMemo(() =>
    movingReleases(props.releases).filter(
      (release) =>
        isTester(session().role) ||
        !isStopped(release) ||
        releaseState(release) !== 'bad',
    ),
  )
  return (
    <>
      {/* A tester cannot do anything about them. */}
      <Show when={!isTester(session().role) && needs().length > 0}>
        <Section title="Needs attention" count={needs().length}>
          <NeedRows needs={needs()} here />
        </Section>
      </Show>
      <Show when={publishes()}>
        <PublishSteps detail={props.detail} platforms={platforms()} />
      </Show>
      <ReadyToInstall builds={props.recent} />
      <Show when={moving().length > 0}>
        <Section title="Releases" count={moving().length} tiled>
          <For each={moving()} keyed={(release) => release.id}>
            {(release) => (
              <ReleaseStage release={release()} app={false} acts={acts} />
            )}
          </For>
        </Section>
        <acts.Sheet />
      </Show>
      <Show
        when={props.recent.length > 0}
        fallback={<Empty title={nothing()} action={props.next} />}
      >
        <Section
          title="Recent builds"
          all={{ title: 'View all', href: links.appBuilds(project().id) }}
        >
          <For each={props.recent.slice(0, RECENT)} keyed={(build) => build.id}>
            {(build) => <BuildRow build={build()} app={false} />}
          </For>
        </Section>
      </Show>
    </>
  )
}

// The sidebar's names, in its order.
const TABS = [
  'overview',
  'builds',
  'testers',
  'releases',
  'health',
  'settings',
] as const

function AppPage(props: { data: AppData }) {
  const runner = useActionRunner()
  const overlays = useOverlays()
  const detail = () => props.data.detail
  const project = () => detail().project
  const pipelines = () => props.data.pipelines()
  // The command bar opens this page with the sheet asked for.
  const [search, setSearch] = useSearchParams()
  const [running, setRunning] = createSignal(() => search.run === '1')
  const stopRunning = () => {
    onFlush(() => setRunning(false))
    if (search.run) setSearch({ run: undefined }, { replace: true })
  }
  const [tab, setTab] = useTabParam(TABS, 'overview', 'tab', [
    ['environments', 'releases'],
    ['stores', 'releases'],
    ['pipelines', 'builds'],
    ['credentials', 'settings'],
  ])
  const meta = () => {
    const now = project()
    return joinMeta(
      now.repository_full_name,
      now.live_version && `Live ${now.live_version}`,
    )
  }
  const builds = () => buildsIn(detail().current_user_role)
  const runs = () => builds() && startable(pipelines()).length > 0
  const action = (): Act | undefined =>
    runs()
      ? { verb: 'Run build', icon: 'play', onAct: () => setRunning(true) }
      : undefined

  const actions = useAppActions(() => project().id)
  const logo = useAppLogo(() => ({ id: project().id, name: project().name }))
  // A new app opens with this sheet, on the way to its first build.
  const [addingPipeline, setAddingPipeline] = createSignal(
    () => search.add === 'pipeline',
  )
  const stopAdding = () => {
    onFlush(() => setAddingPipeline(false))
    if (search.add) setSearch({ add: undefined }, { replace: true })
  }
  const freeze = useAppFreeze(
    () => project().id,
    () => owns(detail()),
  )
  const follow = () => {
    const on = !project().is_favorite
    return runner.run(() => actions.follow.mutate(on), {
      done: on
        ? `Following ${project().name}`
        : `Not following ${project().name}`,
      failed: 'Could not change that',
    })
  }
  // Nothing tells Oore about a commit in a folder, so a person asks.
  const look = async () => {
    const read = await runner.run(() => actions.look.mutate(), {
      failed: 'Could not read the repository',
    })
    if (!read) return
    const count = read.files.length
    overlays.notify(
      read.error ??
        (count === 0
          ? 'No Oore files found'
          : `${count} Oore ${count === 1 ? 'file' : 'files'} found`),
    )
  }
  const menu = (): Array<MenuItem> => [
    pinItem({ title: project().name, href: links.app(project().id) }),
    {
      title: project().is_favorite ? 'Stop following' : 'Follow',
      onAct: () => void follow(),
    },
    ...(owns(detail()) ? [{ title: 'Change logo', onAct: logo.open }] : []),
    ...(builds() && project().repository_provider === 'local_git'
      ? [{ title: 'Look for Oore files', onAct: () => void look() }]
      : []),
    ...freeze.menu(),
  ]
  const adds = (): Act | undefined =>
    builds()
      ? {
          verb: 'Add pipeline',
          icon: 'plus',
          onAct: () => {
            setAddingPipeline(true)
          },
        }
      : undefined
  const next = () => {
    if (detail().pipeline_count === 0) return adds()
    return detail().build_count === 0 ? action() : undefined
  }
  const tabs = (): [Tab, Tab, ...Array<Tab>] => [
    {
      id: 'overview',
      title: 'Overview',
      body: () => (
        <Overview
          detail={detail()}
          recent={props.data.recent()}
          pipelines={pipelines()}
          releases={props.data.releases()}
          next={next()}
        />
      ),
    },
    {
      id: 'builds',
      title: 'Builds',
      count: detail().build_count,
      body: () => (
        <>
          <Show when={!isTester(session().role)}>
            <Pipelines
              app={project()}
              pipelines={pipelines()}
              onRetry={props.data.askAgain()}
              builds={props.data.recent()}
              add={adds()}
            />
          </Show>
          <Show when={detail().pipeline_count > 0}>
            <Section title="Every build" bare>
              <BuildList
                filter={{ project_id: project().id }}
                nothing="No builds yet"
                app={false}
              />
            </Section>
          </Show>
        </>
      ),
    },
    ...(isTester(session().role)
      ? []
      : [
          {
            id: 'testers',
            title: 'Testers',
            body: () => (
              <>
                <InstallLinks pipelines={pipelines()} edits={builds()} />
                <TesterGroups />
                <LatestNotes projectId={project().id} />
              </>
            ),
          },
        ]),
    {
      id: 'releases',
      title: 'Releases',
      body: () => (
        <AppReleases
          projectId={project().id}
          edits={owns(detail())}
          stores={
            owns(detail())
              ? () => <Stores project={project()} actions={actions} />
              : undefined
          }
        />
      ),
    },
    {
      id: 'health',
      title: 'Health',
      body: () => (
        <>
          <AppHealth projectId={project().id} connects={owns(detail())} />
          <Show when={owns(detail())}>
            <Crashlytics projectId={project().id} />
          </Show>
        </>
      ),
    },
    ...(builds() || owns(detail())
      ? [
          {
            id: 'settings',
            title: 'Settings',
            body: () => (
              <AppSettings
                project={project()}
                logo={logo}
                owns={owns(detail())}
              />
            ),
          },
        ]
      : []),
  ]

  return (
    <Page
      title={project().name}
      app={{ id: project().id, name: project().name }}
      crumbs={[{ title: 'Apps', href: links.apps() }]}
      why={project().description ?? undefined}
      meta={meta()}
      state={freeze.state()}
      action={action()}
      menu={menu()}
    >
      <Tabs
        label="App"
        value={offered(tabs(), tab())}
        onChange={setTab}
        tabs={tabs()}
      />
      <Show when={runs()}>
        <RunBuild
          open={running()}
          project={project()}
          pipelines={pipelines()}
          onClose={stopRunning}
        />
      </Show>
      <AddPipeline
        open={builds() && addingPipeline()}
        project={project()}
        onClose={stopAdding}
      />
      <freeze.Sheet />
      <logo.Sheet />
    </Page>
  )
}

export default function AppScreen() {
  return (
    <DetailRoute param="projectId" ask={useAppData}>
      {(data) => <AppPage data={data()} />}
    </DetailRoute>
  )
}
