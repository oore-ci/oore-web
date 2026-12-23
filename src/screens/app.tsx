// One app: what needs someone here, its pipelines and its builds.
import type {
  Build,
  Pipeline,
  ProjectDetailResponse,
} from '@oore/client/models'
import {
  getProjectOptions,
  listBuildsOptions,
  listPipelinesOptions,
  listReleasesOptions,
} from '@oore/client/solid-query'
import { useNavigate, useSearchParams } from '@solidjs/router'
import { useQuery } from '@tanstack/solid-query'
import {
  createMemo,
  createSignal,
  For,
  lazy,
  Loading,
  onFlush,
  Show,
} from 'solid-js'
import { answer } from '../data/answer'
import { optional, scoped } from '../data/cache'
import { client } from '../data/client'
import { links } from '../data/links'
import { useAppActions } from '../data/app-actions'
import {
  buildsIn,
  can,
  isTester,
  manages,
  seesEveryApp,
} from '../data/permissions'
import { startable } from '../data/run-build'
import { session } from '../data/session'
import { ago, nowSeconds } from '../data/time'
import { useNeeds } from '../data/use-needs'
import {
  Field,
  Page,
  Section,
  Sheet,
  Tabs,
  useOverlays,
  type Act,
  type Fact,
  type MenuItem,
  type Tab,
} from '../kit'
import { AddPipeline } from './add-pipeline'
import { AppCover } from './app-cover'
import { Pipelines } from './app-pipelines'
import { AppReleases } from './app-releases'
import { useAppFreeze } from './app-freeze'
import { BuildRow } from './build-row'
import { DetailRoute } from './detail-route'
import { InStores } from './in-stores'
import { NeedsSection } from './needs-section'
import { RunBuild } from './run-build'
import {
  pinItem,
  useActionRunner,
  useSheetDraft,
  useTabParam,
} from './screen-helpers'

const AppSettings = lazy(() =>
  import('./app-settings').then((module) => ({ default: module.AppSettings })),
)
const AppHealth = lazy(() =>
  import('./app-health').then((module) => ({ default: module.AppHealth })),
)
const HealthBeside = lazy(() =>
  import('./app-health').then((module) => ({ default: module.HealthBeside })),
)
const BuildList = lazy(() =>
  import('./build-list').then((module) => ({ default: module.BuildList })),
)

const RECENT = 8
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

function Overview(props: {
  detail: ProjectDetailResponse
  pipelines: Array<Pipeline>
  recent: Array<Build>
  /** Offered where the app has no pipeline yet. */
  add: Act | undefined
}) {
  const project = () => props.detail.project
  const everyNeed = useNeeds()
  const needs = () =>
    everyNeed().filter((need) => need.app?.id === project().id)
  const allBuilds = () =>
    props.detail.build_count > RECENT
      ? { title: 'All builds', href: links.appBuilds(project().id) }
      : undefined
  return (
    <>
      {/* A tester cannot do anything about them. */}
      <Show when={!isTester(session().role)}>
        <NeedsSection needs={needs()} />
      </Show>
      <Pipelines
        app={project()}
        pipelines={props.pipelines}
        builds={props.recent}
        add={props.add}
      />
      <Show when={props.recent.length > 0}>
        <Section title="Recent builds" all={allBuilds()}>
          <For each={props.recent.slice(0, RECENT)} keyed={(build) => build.id}>
            {(build) => (
              <BuildRow build={build()} app={false} known={props.recent} />
            )}
          </For>
        </Section>
      </Show>
    </>
  )
}

const TABS = ['overview', 'builds', 'releases', 'health', 'settings'] as const

function AppPage(props: { data: AppData }) {
  const navigate = useNavigate()
  const overlays = useOverlays()
  const runner = useActionRunner()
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
  ])
  const facts = (): Array<Fact> =>
    [
      { label: 'Code', value: project().repository_full_name },
      { label: 'Branch', value: project().default_branch },
      { label: 'Pipelines', value: pipelines().length || undefined },
      { label: 'Builds', value: detail().build_count || undefined },
      {
        label: 'Built',
        value:
          props.data.recent()[0] &&
          ago(nowSeconds() - props.data.recent()[0].queued_at),
      },
    ].flatMap((fact) =>
      fact.value ? [{ label: fact.label, value: fact.value }] : [],
    )
  const builds = () =>
    can(session().role, 'builds:write') || buildsIn(detail().current_user_role)
  const runs = () => builds() && startable(pipelines()).length > 0
  const action = (): Act | undefined =>
    runs() ? { verb: 'Run build', onAct: () => setRunning(true) } : undefined

  const actions = useAppActions(() => project().id)
  const owns = () =>
    seesEveryApp(session().role) || manages(detail().current_user_role)
  const sheet = useSheetDraft<{
    name: string
    branch: string
    adds: boolean
  }>(actions.update)
  const edit = () =>
    sheet.open({
      name: project().name,
      branch: project().default_branch ?? '',
      adds: project().auto_add_pipelines,
    })
  const save = async () => {
    const now = sheet.draft()
    if (!now) return
    if (now.name.trim() === '') return sheet.refuse('name', 'Name the app')
    await sheet.submit(
      () =>
        actions.update.mutate({
          name: now.name.trim(),
          default_branch: now.branch.trim() || null,
          auto_add_pipelines: now.adds,
        }),
      () => overlays.notify('Saved'),
    )
  }
  const remove = () => {
    const name = project().name
    return runner.confirmAndRun(
      {
        title: `Delete ${name}?`,
        consequence: 'Its pipelines, builds, files and releases go with it.',
        verb: 'Delete app',
      },
      async () => {
        await actions.remove.mutate()
        navigate(links.apps())
      },
      { done: `Deleted ${name}`, failed: 'Could not delete the app' },
    )
  }
  const [covering, setCovering] = createSignal(false)
  const [addingPipeline, setAddingPipeline] = createSignal(false)
  const freeze = useAppFreeze(() => project().id, owns)
  const follow = () => {
    const on = !project().is_favorite
    return runner.run(() => actions.follow.mutate(on), {
      done: on
        ? `Following ${project().name}`
        : `Not following ${project().name}`,
      failed: 'Could not change that',
    })
  }
  const menu = (): Array<MenuItem> => [
    pinItem({ title: project().name, href: links.app(project().id) }),
    {
      title: project().is_favorite ? 'Stop following' : 'Follow',
      onAct: () => void follow(),
    },
    ...(builds()
      ? [
          {
            title: 'Add pipeline',
            onAct: () => {
              setAddingPipeline(true)
            },
          },
        ]
      : []),
    {
      title: 'Change icon',
      onAct: () => {
        setCovering(true)
      },
    },
    ...freeze.menu(),
    ...(owns()
      ? [
          { title: 'Edit app', onAct: edit },
          { title: 'Delete app', onAct: () => void remove() },
        ]
      : []),
  ]
  const tabs = (): [Tab, Tab, ...Array<Tab>] => [
    {
      id: 'overview',
      title: 'Overview',
      body: () => (
        <Overview
          detail={detail()}
          pipelines={pipelines()}
          recent={props.data.recent()}
          add={
            builds()
              ? { verb: 'Add pipeline', onAct: () => setAddingPipeline(true) }
              : undefined
          }
        />
      ),
    },
    {
      id: 'builds',
      title: 'Builds',
      body: () => (
        <BuildList
          filter={{ project_id: project().id }}
          nothing="No builds yet"
          app={false}
        />
      ),
    },
    {
      id: 'releases',
      title: 'Releases',
      body: () => <AppReleases projectId={project().id} edits={owns()} />,
    },
    {
      id: 'health',
      title: 'Health',
      body: () => <AppHealth projectId={project().id} />,
    },
    ...(owns()
      ? [
          {
            id: 'settings',
            title: 'Settings',
            body: () => <AppSettings project={project()} />,
          },
        ]
      : []),
  ]

  return (
    <Page
      title={project().name}
      cover={{ id: project().id, name: project().name }}
      up={links.apps()}
      about="App"
      facts={facts()}
      side={
        <>
          <Show when={tab() !== 'releases'}>
            <InStores releases={props.data.releases()} />
          </Show>
          <Show when={tab() !== 'health'}>
            <Loading>
              <HealthBeside projectId={project().id} />
            </Loading>
          </Show>
        </>
      }
      state={freeze.state()}
      action={action()}
      menu={menu()}
    >
      <Tabs label="App" value={tab()} onChange={setTab} tabs={tabs()} />
      <Show when={runs()}>
        <RunBuild
          open={running()}
          project={project()}
          pipelines={pipelines()}
          onClose={stopRunning}
        />
      </Show>
      <AddPipeline
        open={addingPipeline()}
        project={project()}
        onClose={() => setAddingPipeline(false)}
      />
      <freeze.Sheet />
      <AppCover
        app={{ id: project().id, name: project().name }}
        open={covering()}
        onClose={() => setCovering(false)}
      />
      <Sheet
        open={sheet.isOpen()}
        title={`Edit ${project().name}`}
        verb="Save"
        pending={actions.update.isPending}
        error={sheet.error(actions.update)}
        onClose={sheet.close}
        onDone={() => void save()}
      >
        <Field
          kind="text"
          label="Name"
          value={sheet.draft()?.name ?? ''}
          onChange={sheet.field('name')}
        />
        <Field
          kind="code"
          label="Default branch"
          value={sheet.draft()?.branch ?? ''}
          onChange={sheet.field('branch')}
        />
        <Field
          kind="toggle"
          label="Add pipelines found in the repository"
          value={sheet.draft()?.adds ?? false}
          onChange={sheet.field('adds')}
        />
      </Sheet>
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
