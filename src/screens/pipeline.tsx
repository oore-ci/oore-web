// One pipeline: its file, what starts it, how it signs and publishes, and
// its builds.
import type {
  Build,
  Pipeline,
  PipelineDetailResponse,
  Project,
  PipelineWorkflowSummary,
} from '@oore/client/models'
import { exportPipelineYaml } from '@oore/client/operations'
import {
  getPipelineIosSigningOptions,
  getPipelineOptions,
  getProjectOptions,
  listBuildsOptions,
  listPipelineWorkflowsOptions,
} from '@oore/client/solid-query'
import { useNavigate, useParams, useSearchParams } from '@solidjs/router'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, createSignal, For, lazy, onFlush, Show } from 'solid-js'
import { answer } from '../data/answer'
import { isGoing } from '../data/builds'
import { optional, scoped, when } from '../data/cache'
import { client } from '../data/client'
import { copyText } from '../data/files'
import { usePublishReadiness } from '../data/readiness'
import { links } from '../data/links'
import { buildsIn } from '../data/permissions'
import {
  changes,
  editOf,
  usePipelineActions,
  type PipelineEdit,
} from '../data/pipeline-actions'
import { workflowLine } from '../data/pipeline-setup'
import { ownBuild, trouble } from '../data/pipelines'
import { typicalRun } from '../data/pace'
import { span } from '../data/time'
import {
  Empty,
  Field,
  Page,
  Row,
  Section,
  Sheet,
  Tabs,
  useOverlays,
  type Act,
  type Fact,
  type MenuItem,
  type Tab,
} from '../kit'
import { BuildRow } from './build-row'
import { InstallLinks } from './install-links'
import { PipelineDevices } from './pipeline-devices'
import { PipelineRules } from './pipeline-rules'
import { PipelineSetup } from './pipeline-setup'
import { Findings } from './readiness'
import { RunBuild } from './run-build'
import { RunsSection } from './runs-section'
import {
  offered,
  pinItem,
  useActionRunner,
  useSheetDraft,
  useTabParam,
} from './screen-helpers'

const BuildList = lazy(() =>
  import('./build-list').then((module) => ({ default: module.BuildList })),
)
const Secrets = lazy(() =>
  import('./secrets').then((module) => ({ default: module.Secrets })),
)

const RECENT = 8
const KNOWN = 30
/** Runs drawn beside the pipeline. */
const RUNS = 20

function Setup(props: {
  pipeline: Pipeline
  project: Project
  edits: boolean
}) {
  const ready = usePublishReadiness(
    () => props.pipeline.id,
    () => props.edits,
  )
  return (
    <>
      <PipelineSetup
        pipeline={props.pipeline}
        project={props.project}
        edits={props.edits}
      />
      <PipelineRules
        pipeline={props.pipeline}
        project={props.project}
        edits={props.edits}
      />
      <Findings title="What the stores say" items={ready()} />
      <Show when={props.edits}>
        <PipelineDevices pipeline={props.pipeline} />
        <InstallLinks pipeline={props.pipeline} />
      </Show>
    </>
  )
}

function Overview(props: {
  pipeline: Pipeline
  project: Project
  workflows: Array<PipelineWorkflowSummary>
  recentBuilds: Array<Build>
  /** What is said where no build is. */
  nothing: string
  /** Starts the first build. Absent for people who cannot. */
  run: Act | undefined
}) {
  // One workflow, or the one the pipeline is pinned to, is not a list.
  const workflows = () =>
    props.workflows.length > 1 && !props.pipeline.workflow
      ? props.workflows
      : []
  const allBuilds = () => ({
    title: 'All builds',
    href: `${links.pipeline(props.project.id, props.pipeline.id)}?tab=builds`,
  })

  return (
    <>
      <Show
        when={props.recentBuilds.length > 0}
        fallback={<Empty title={props.nothing} action={props.run} />}
      >
        <Section title="Recent builds" all={allBuilds()}>
          <For
            each={props.recentBuilds.slice(0, RECENT)}
            keyed={(build) => build.id}
          >
            {(build) => (
              <BuildRow build={build()} app={false} pipeline={false} />
            )}
          </For>
        </Section>
      </Show>
      <Show when={workflows().length > 0}>
        <Section title="Workflows">
          <For each={workflows()} keyed={(workflow) => workflow.name}>
            {(workflow) => {
              const line = createMemo(() => workflowLine(workflow()))
              return (
                <Row
                  state={line().bad ? 'bad' : undefined}
                  title={workflow().name}
                  meta={line().text}
                  end={{ text: workflow().triggers.join(', ') }}
                />
              )
            }}
          </For>
        </Section>
      </Show>
    </>
  )
}

const TABS = ['overview', 'builds', 'setup', 'secrets'] as const

function PipelinePage(props: {
  detail: PipelineDetailResponse
  project: Project
  projectRole: Parameters<typeof buildsIn>[0]
  workflows: Array<PipelineWorkflowSummary>
  recentBuilds: Array<Build>
}) {
  const navigate = useNavigate()
  const overlays = useOverlays()
  const runner = useActionRunner()
  const pipeline = () => props.detail.pipeline
  const actions = usePipelineActions(() => pipeline().id)

  // The command bar opens this page with the sheet asked for.
  const [search, setSearch] = useSearchParams()
  const [running, setRunning] = createSignal(() => search.run === '1')
  const stopRunning = () => {
    onFlush(() => setRunning(false))
    if (search.run) setSearch({ run: undefined }, { replace: true })
  }
  const sheet = useSheetDraft<PipelineEdit>(actions.update)
  const [tab, setTab] = useTabParam(TABS, 'overview')
  const edits = () => buildsIn(props.projectRole)
  const wrong = () => trouble(pipeline())
  // Said only for settings Oore keeps: a file may bring its own signing.
  const signs = () =>
    edits() &&
    ownBuild(pipeline()) !== undefined &&
    pipeline().execution_config.platforms.includes('ios')
  const signing = useQuery(() =>
    when(
      optional(
        getPipelineIosSigningOptions({
          client: client(),
          path: { pipeline_id: pipeline().id },
        }),
      ),
      signs(),
    ),
  )
  const needsSigning = () =>
    signs() && signing.isSuccess && signing.data?.enabled === false
  const state = () => {
    const what = wrong()
    if (what) return { is: 'bad' as const, text: what }
    if (needsSigning()) {
      return { is: 'need' as const, text: 'Needs signing before it can build' }
    }
    return pipeline().enabled ? undefined : { is: 'none' as const, text: 'Off' }
  }
  const action = (): Act | undefined =>
    edits() && pipeline().enabled
      ? { verb: 'Run build', icon: 'play', onAct: () => setRunning(true) }
      : undefined

  /** What leads to the first build: signing, where it cannot do without. */
  const first = (): Act | undefined =>
    needsSigning() && edits()
      ? {
          verb: 'Set up signing',
          href: links.pipelineSetup(props.project.id, pipeline().id),
        }
      : action()

  const turn = (on: boolean) =>
    runner.run(() => actions.update.mutate({ enabled: on }), {
      done: `${pipeline().name} is ${on ? 'on' : 'off'}`,
      failed: 'Could not change the pipeline',
    })
  const save = async () => {
    const now = sheet.draft()
    if (!now) return
    if (now.name.trim() === '') return sheet.refuse('name', 'Name the pipeline')
    await sheet.submit(
      () => actions.update.mutate(changes(pipeline(), now)),
      () => overlays.notify(`${now.name.trim()} saved`),
    )
  }
  const remove = () => {
    const name = pipeline().name
    return runner.confirmAndRun(
      {
        title: `Delete ${name}?`,
        consequence: 'Its builds stay. Its signing, secrets and settings go.',
        verb: 'Delete pipeline',
        danger: true,
      },
      async () => {
        await actions.remove.mutate()
        navigate(links.app(props.project.id))
      },
      { done: `Deleted ${name}`, failed: 'Could not delete the pipeline' },
    )
  }
  const pinning = () =>
    pinItem({
      title: pipeline().name,
      of: props.project.name,
      href: links.pipeline(props.project.id, pipeline().id),
    })
  const facts = (): Array<Fact> => {
    const builds = props.recentBuilds
    const good = builds.find((build) => build.status === 'succeeded')
    const typical = good && typicalRun(good, builds)
    const ended = builds.filter(
      (build) => !isGoing(build) && build.status !== 'canceled',
    )
    const passed = ended.filter((build) => build.status === 'succeeded')
    return [
      { label: 'Usually', value: typical && span(typical) },
      {
        label: 'Succeeded',
        value: ended.length > 0 && `${passed.length} of ${ended.length}`,
      },
      { label: 'Builds', value: props.detail.build_count },
    ].flatMap((fact) =>
      fact.value ? [{ label: fact.label, value: fact.value }] : [],
    )
  }
  /** The settings as a file to commit, so the repository says how it builds. */
  const copyFile = async () => {
    const made = await runner.run(
      () =>
        exportPipelineYaml({
          client: client(),
          body: {
            execution_config: pipeline().execution_config,
            trigger_config: pipeline().trigger_config,
          },
        }),
      { failed: 'Could not write the file' },
    )
    if (!made) return
    const copied = made.yaml ? await copyText(made.yaml) : false
    overlays.notify(
      made.yaml
        ? copied
          ? `Copied. Commit it as ${pipeline().config_path}`
          : 'Could not copy the file'
        : (made.errors[0] ?? 'Could not write the file'),
    )
  }
  const menu = (): Array<MenuItem> =>
    edits()
      ? [
          pinning(),
          {
            title: 'Edit',
            onAct: () => sheet.open(editOf(pipeline())),
          },
          ...(ownBuild(pipeline())
            ? [{ title: 'Copy as a file', onAct: () => void copyFile() }]
            : []),
          pipeline().enabled
            ? { title: 'Turn off', onAct: () => void turn(false) }
            : { title: 'Turn on', onAct: () => void turn(true) },
          { title: 'Delete pipeline', onAct: () => void remove() },
        ]
      : [pinning()]

  const tabs = (): [Tab, Tab, ...Array<Tab>] => [
    {
      id: 'overview',
      title: 'Overview',
      body: () => (
        <Overview
          pipeline={pipeline()}
          project={props.project}
          workflows={props.workflows}
          recentBuilds={props.recentBuilds}
          nothing={
            props.detail.build_count ? 'Builds did not load' : 'No builds yet'
          }
          run={props.detail.build_count ? undefined : first()}
        />
      ),
    },
    {
      id: 'builds',
      title: 'Builds',
      count: props.detail.build_count,
      body: () => (
        <BuildList
          filter={{ pipeline_id: pipeline().id }}
          nothing="No builds yet"
          app={false}
          pipeline={false}
        />
      ),
    },
    {
      id: 'setup',
      title: 'Setup',
      body: () => (
        <Setup pipeline={pipeline()} project={props.project} edits={edits()} />
      ),
    },
    ...(edits()
      ? [
          {
            id: 'secrets',
            title: 'Secrets',
            body: () => <Secrets scope={{ pipelineId: pipeline().id }} />,
          },
        ]
      : []),
  ]

  return (
    <Page
      title={pipeline().name}
      crumbs={[
        { title: 'Apps', href: links.apps() },
        { title: props.project.name, href: links.app(props.project.id) },
      ]}
      state={state()}
      about="Pipeline"
      facts={facts()}
      side={<RunsSection runs={props.recentBuilds} most={RUNS} />}
      action={action()}
      menu={menu()}
    >
      <Tabs
        label="Pipeline"
        value={offered(tabs(), tab())}
        onChange={setTab}
        tabs={tabs()}
      />
      <RunBuild
        open={edits() && running()}
        project={props.project}
        pipelines={[pipeline()]}
        pipelineId={pipeline().id}
        onClose={stopRunning}
      />
      <Sheet
        open={sheet.isOpen()}
        title={`Edit ${pipeline().name}`}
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
          error={sheet.wrong('name')}
          onChange={sheet.field('name')}
        />
        <Field
          kind="code"
          label="File"
          value={sheet.draft()?.file ?? ''}
          onChange={sheet.field('file')}
        />
        <Field
          kind="code"
          label="Workflow"
          value={sheet.draft()?.workflow ?? ''}
          onChange={sheet.field('workflow')}
        />
        <Field
          kind="number"
          label="Stop after"
          unit="minutes"
          value={sheet.draft()?.timeoutMinutes ?? 0}
          onChange={sheet.field('timeoutMinutes')}
        />
      </Sheet>
    </Page>
  )
}

function Loaded(props: { projectId: string; pipelineId: string }) {
  const found = useQuery(() =>
    scoped(
      getPipelineOptions({
        client: client(),
        path: { pipeline_id: props.pipelineId },
      }),
    ),
  )
  const app = useQuery(() =>
    scoped(
      getProjectOptions({
        client: client(),
        path: { project_id: props.projectId },
      }),
    ),
  )
  const listed = useQuery(() =>
    optional(
      listPipelineWorkflowsOptions({
        client: client(),
        path: { pipeline_id: props.pipelineId },
      }),
    ),
  )
  const recent = useQuery(() =>
    optional(
      listBuildsOptions({
        client: client(),
        query: { pipeline_id: props.pipelineId, limit: KNOWN },
      }),
    ),
  )
  return (
    <Show when={found.data}>
      {(detail) => (
        <Show when={app.data}>
          {(project) => (
            <PipelinePage
              detail={detail()}
              project={project().project}
              projectRole={project().current_user_role}
              workflows={answer(listed)?.workflows ?? []}
              recentBuilds={answer(recent)?.builds ?? []}
            />
          )}
        </Show>
      )}
    </Show>
  )
}

export default function PipelineScreen() {
  const params = useParams()
  return (
    <Show when={params.pipelineId} keyed>
      {(pipelineId) => (
        <Loaded projectId={params.projectId ?? ''} pipelineId={pipelineId} />
      )}
    </Show>
  )
}
