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
import { useNavigate, useSearchParams } from '@solidjs/router'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, createSignal, For, lazy, onFlush, Show } from 'solid-js'
import { answer } from '../data/answer'
import { optional, scoped } from '../data/cache'
import { client } from '../data/client'
import { listState } from '../data/builds'
import { links } from '../data/links'
import { typicalRun } from '../data/pace'
import { useAppActions } from '../data/app-actions'
import { buildsIn, can, manages, seesEveryApp } from '../data/permissions'
import { sendsEvents, triggers, trouble } from '../data/pipelines'
import { startable } from '../data/run-build'
import { session } from '../data/session'
import { byPipeline, runMarks, runsLine } from '../data/strips'
import { nowSeconds } from '../data/time'
import { useNeeds } from '../data/use-needs'
import {
  Bad,
  Empty,
  Field,
  Page,
  Row,
  Section,
  Sheet,
  Split,
  Strip,
  Tabs,
  took,
  useOverlays,
  type Act,
  type MenuItem,
  type Tab,
} from '../kit'
import { AddPipeline } from './add-pipeline'
import { AppLine, AppReleases } from './app-releases'
import { useAppFreeze } from './app-freeze'
import { BuildRow } from './build-row'
import { DetailRoute } from './detail-route'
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
const BuildList = lazy(() =>
  import('./build-list').then((module) => ({ default: module.BuildList })),
)

const RECENT = 5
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

function PipelineRow(props: {
  pipeline: Pipeline
  sendsEvents: boolean
  /** Its last runs, newest first. */
  runs: Array<Build>
}) {
  const marks = createMemo(() => runMarks(props.runs, nowSeconds()))
  const wrong = () => trouble(props.pipeline)
  const meta = () =>
    props.pipeline.enabled
      ? triggers(props.pipeline, props.sendsEvents)
      : 'Off'
  /** How its newest build stands. */
  const state = () => {
    if (wrong()) return 'bad'
    const newest = props.runs[0]
    return newest ? listState(newest) : 'wait'
  }
  const usually = () => {
    const newest = props.runs.find((build) => build.status === 'succeeded')
    const typical = newest && typicalRun(newest, props.runs)
    return typical ? took(typical * 1000) : ''
  }
  return (
    <Row
      state={state()}
      title={props.pipeline.name}
      meta={<Show when={wrong()} fallback={meta()}>{(what) => <Bad>{what()}</Bad>}</Show>}
      href={links.pipeline(props.pipeline.project_id, props.pipeline.id)}
      drawing={<Strip label={runsLine(props.runs)} marks={marks()} />}
      end={{ text: usually() }}
    />
  )
}

function Overview(props: {
  detail: ProjectDetailResponse
  pipelines: Array<Pipeline>
  recent: Array<Build>
  releases: Array<Release>
  /** Offered where the app has no pipeline yet. */
  add: Act | undefined
}) {
  const project = () => props.detail.project
  const everyNeed = useNeeds()
  const needs = () =>
    everyNeed().filter((need) => need.app?.id === project().id)
  const runs = createMemo(() => byPipeline(props.recent))
  const allBuilds = () =>
    props.detail.build_count > RECENT
      ? { title: 'All builds', href: links.appBuilds(project().id) }
      : undefined
  return (
    <>
      <AppLine releases={props.releases} />
      <Split
        even
        side={
          <Show
            when={props.pipelines.length > 0}
            fallback={<Empty title="No pipelines yet" action={props.add} />}
          >
            <Section title="Pipelines" action={props.add}>
              <For each={props.pipelines} keyed={(pipeline) => pipeline.id}>
                {(pipeline) => (
                  <PipelineRow
                    pipeline={pipeline()}
                    sendsEvents={sendsEvents(project())}
                    runs={runs().get(pipeline().id) ?? []}
                  />
                )}
              </For>
            </Section>
          </Show>
        }
      >
        <NeedsSection needs={needs()} local />
      </Split>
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

const TABS = ['overview', 'builds', 'releases', 'settings'] as const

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
  const meta = () =>
    [project().repository_full_name, project().default_branch]
      .filter(Boolean)
      .join(' · ')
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
          releases={props.data.releases()}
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
      body: () => <AppReleases projectId={project().id} />,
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
      meta={meta()}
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
