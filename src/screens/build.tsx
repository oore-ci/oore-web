// One build: where it stands, its steps on one time axis with the log of
// the step that matters, and the files it produced.
import type {
  Artifact,
  Build,
  BuildDetailResponse,
  Release,
} from '@oore/client/models'
import {
  getBuildFailureHintOptions,
  getBuildOptions,
  listArtifactsOptions,
  listReleasesOptions,
} from '@oore/client/solid-query'
import { useNavigate, useSearchParams } from '@solidjs/router'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, createSignal, For, lazy, Loading, Show } from 'solid-js'
import { useBuildActions } from '../data/build-actions'
import { useBuildLog } from '../data/build-log'
import { hero } from '../data/board'
import {
  appOf,
  filesStay,
  inWords,
  isGoing,
  personOf,
  verdict,
} from '../data/builds'
import { installDevice, installFor } from '../data/installs'
import { optional, scoped, when } from '../data/cache'
import { client } from '../data/client'
import { copyText, fileSize, saveText } from '../data/files'
import { links } from '../data/links'
import { pollNow } from '../data/live'
import { pace, typicalRun, usualSteps } from '../data/pace'
import { can, isTester } from '../data/permissions'
import { refresh } from '../data/refresh'
import { session } from '../data/session'
import { runMarks, runsLine } from '../data/strips'
import { testsLine } from '../data/tests'
import { useBuildTests, useExplanation } from '../data/use-explanation'
import { lastPassed, useNeighbours } from '../data/use-neighbours'
import {
  failureLine,
  leadCause,
  leadStep,
  logLines,
  logText,
  looseLog,
  readLog,
  retryLabel,
  stepState,
  timeline,
} from '../data/steps'
import { nowSeconds, since, thisSecond } from '../data/time'
import { answer } from '../data/answer'
import {
  ActButton,
  Board,
  Button,
  Empty,
  Face,
  Field,
  Log,
  Meter,
  Mono,
  Page,
  Pending,
  Row,
  Runs,
  Section,
  Sheet,
  Steps,
  Strip,
  took,
  Track,
  Verdict,
  useOverlays,
  type Act,
  type Crumb,
  type Fact,
  type MenuItem,
} from '../kit'
import { FailedTests, Why } from './build-why'
import { DetailRoute } from './detail-route'
import { useReleaseActs } from './release-acts'
import { ReleaseRow } from './release-row'
import {
  useActionRunner,
  useArtifactOpen,
  useSheetDraft,
} from './screen-helpers'

const TesterBuild = lazy(() =>
  import('./tester-build').then((module) => ({ default: module.TesterBuild })),
)

const GOING_POLL_MS = 5000
const SHA = 7
/** Runs of the pipeline drawn beside the build. */
const AROUND = 20

function crumbs(build: Build): Array<Crumb> {
  return [
    {
      title: appOf(build).name,
      href: links.app(build.project_id),
      app: appOf(build),
    },
    ...(build.context?.pipeline_name
      ? [
          {
            title: [build.context.pipeline_name, build.workflow]
              .filter(Boolean)
              .join(' · '),
            href: links.pipeline(build.project_id, build.pipeline_id),
          },
        ]
      : []),
    { title: `#${build.build_number}` },
  ]
}

function version(build: Build): string | undefined {
  if (!build.version_name) return undefined
  return build.version_code
    ? `${build.version_name} (${build.version_code})`
    : build.version_name
}

function facts(build: Build, stay: string | undefined): Array<Fact> {
  const ref = build.branch ?? build.trigger_ref
  const by = personOf(build)
  const how = inWords(build.trigger_event ?? build.trigger_type)
  return [
    {
      label: 'Commit',
      value: build.commit_sha && <Mono>{build.commit_sha.slice(0, SHA)}</Mono>,
    },
    { label: 'Branch', value: ref && <Mono>{ref}</Mono> },
    {
      label: 'Started by',
      value: by ? (
        <>
          <Face name={by} /> {by} · {how}
        </>
      ) : (
        how
      ),
    },
    { label: 'Runner', value: build.context?.runner_name },
    { label: 'Files', value: stay },
  ].flatMap((fact) =>
    fact.value ? [{ label: fact.label, value: fact.value }] : [],
  )
}

function Files(props: { files: Array<Artifact> }) {
  const { openingId, open } = useArtifactOpen()
  const device = installDevice(navigator.userAgent)
  // On a phone, the file made for it installs instead of downloading.
  const mine = () => installFor(props.files, device, nowSeconds())
  return (
    <Show when={props.files.length > 0}>
      <Section title="Files" count={props.files.length}>
        <For each={props.files} keyed={(file) => file.id}>
          {(file) => (
            <Row
              title={<Mono>{file().name}</Mono>}
              end={
                file().file_size
                  ? { text: fileSize(file().file_size ?? 0) }
                  : undefined
              }
            >
              <Show
                when={mine()?.id === file().id}
                fallback={
                  <Button
                    pending={openingId() === file().id}
                    onClick={() => void open(file(), 'download')}
                  >
                    Download
                  </Button>
                }
              >
                <Button
                  primary
                  pending={openingId() === file().id}
                  onClick={() => void open(file(), 'install')}
                >
                  Install
                </Button>
              </Show>
            </Row>
          )}
        </For>
      </Section>
    </Show>
  )
}

function Released(props: { releases: Array<Release> }) {
  const acts = useReleaseActs()
  return (
    <Show when={props.releases.length > 0}>
      <Section title="In the stores" count={props.releases.length}>
        <For each={props.releases} keyed={(release) => release.id}>
          {(release) => (
            <ReleaseRow release={release()} by="store">
              <For each={acts.pair(release())} keyed={(act) => act.verb}>
                {(act) => <ActButton act={act()} />}
              </For>
            </ReleaseRow>
          )}
        </For>
      </Section>
      <acts.Sheet />
    </Show>
  )
}

/** The builds around this one: the last that passed, and the pipeline's run. */
function Around(props: {
  build: Build
  earlier: ReadonlyArray<Build>
  typical: number | undefined
}) {
  const passed = createMemo(() => lastPassed(props.earlier))
  const runs = createMemo(() => [props.build, ...props.earlier])
  const marks = createMemo(() => runMarks(runs(), nowSeconds(), AROUND))
  return (
    <Show when={props.earlier.length > 0}>
      <Section
        title={props.build.context?.pipeline_name ?? 'Pipeline'}
        aside={
          props.typical ? `Usually ${took(props.typical * 1000)}` : undefined
        }
      >
        <Runs>
          <Strip label={runsLine(runs(), AROUND)} marks={marks()} />
        </Runs>
        <Show when={passed()}>
          {(good) => (
            <Row
              state="ok"
              title={`Last passed, #${good().build.build_number}`}
              meta={good().build.commit_title ?? undefined}
              href={links.build(good().build.id)}
              when={since(
                good().build.finished_at ?? good().build.updated_at,
              )}
            />
          )}
        </Show>
      </Section>
    </Show>
  )
}

function BuildPage(props: { detail: BuildDetailResponse }) {
  const navigate = useNavigate()
  const overlays = useOverlays()
  const runner = useActionRunner()
  const build = () => props.detail.build
  const buildId = () => build().id
  const path = () => ({ build_id: buildId() })
  const going = createMemo(() => isGoing(build()))
  const stopped = () =>
    build().status === 'failed' || build().status === 'timed_out'

  const files = useQuery(() =>
    optional(listArtifactsOptions({ client: client(), path: path() })),
  )
  const hint = useQuery(() =>
    when(
      optional(getBuildFailureHintOptions({ client: client(), path: path() })),
      stopped(),
    ),
  )
  const released = useQuery(() =>
    optional(
      listReleasesOptions({
        client: client(),
        query: { build_id: buildId() },
      }),
    ),
  )
  const releases = () => answer(released)?.releases ?? []
  const tests = useBuildTests(buildId, () => !going())
  const told = useExplanation(buildId, stopped, () => build().finished_at)
  const log = useBuildLog(buildId, going, () => refresh('Builds'))
  const hasLog = createMemo(() => log.lines().length > 0)
  const actions = useBuildActions(buildId)

  const read = createMemo(() =>
    readLog(log.lines(), build().step_results ?? []),
  )
  const steps = () => read().steps
  // A log that names no steps is shown whole.
  const whole = () =>
    steps().every((step) => step.lines.length === 0) && read().loose.length > 0
      ? looseLog(read().loose, build().status)
      : undefined
  const writes = () => can(session().role, 'builds:write')
  const waitsForApproval = () => build().approval?.state === 'pending'

  const rejectSheet = useSheetDraft<{ reason: string }>(actions.reject)

  const open = (next: Build, said: string) => {
    overlays.notify(said)
    navigate(links.build(next.id))
  }
  const cancel = () =>
    runner.confirmAndRun(
      {
        title: `Cancel build #${build().build_number}?`,
        consequence: 'The runner stops and the build ends as canceled.',
        verb: 'Cancel build',
        keep: 'Keep running',
      },
      () => actions.cancel.mutate(),
      { done: 'Cancel requested', failed: 'Could not cancel the build' },
    )
  const runAgain = async () => {
    const made = await runner.run(() => actions.runAgain.mutate(), {
      failed: 'Could not run the build again',
    })
    if (made) open(made.build, `Queued as #${made.build.build_number}`)
  }
  const retry = async (step: string) => {
    const made = await runner.run(() => actions.retryStep.mutate(step), {
      failed: `Could not retry the ${retryLabel(step)}`,
    })
    if (made) open(made.build, `Queued as #${made.build.build_number}`)
  }
  const approve = () =>
    void runner.run(() => actions.approve.mutate(), {
      done: 'Approved',
      failed: 'Could not approve the build',
    })
  const reject = async () => {
    const draft = rejectSheet.draft()
    if (!draft) return
    await rejectSheet.submit(
      () => actions.reject.mutate(draft.reason),
      () => overlays.notify('Rejected'),
    )
  }

  const explanation = () => answer(told.found, stopped())
  const mayExplain = () => writes() && told.offered()
  const explain = () =>
    runner.run(() => told.explain.mutate(true), {
      failed: 'Could not explain the build',
    })

  const action = (): Act | undefined => {
    if (waitsForApproval()) {
      return build().approval?.can_decide
        ? {
            verb: 'Approve',
            pending: actions.approve.isPending,
            onAct: approve,
          }
        : undefined
    }
    if (!writes()) return undefined
    if (going()) {
      return {
        verb: 'Cancel',
        plain: true,
        pending: actions.cancel.isPending,
        onAct: () => void cancel(),
      }
    }
    return {
      verb: 'Run again',
      plain: build().status === 'succeeded',
      pending: actions.runAgain.isPending,
      onAct: () => void runAgain(),
    }
  }
  const menu = (): Array<MenuItem> => {
    const commit = build().commit_sha
    const host = build().context?.repository_host_url
    const repository = build().context?.repository_full_name
    // A rehearsal's uploads are offered as its release, not as a retry.
    const retryable =
      writes() && !build().rehearsal ? (props.detail.retryable_steps ?? []) : []
    return [
      ...(waitsForApproval() && build().approval?.can_decide
        ? [
            {
              title: 'Reject',
              onAct: () => rejectSheet.open({ reason: '' }),
            },
          ]
        : []),
      ...(waitsForApproval() && writes()
        ? [{ title: 'Cancel build', onAct: () => void cancel() }]
        : []),
      ...(stopped() && mayExplain() && !explanation()
        ? [{ title: 'Explain with AI', onAct: () => void explain() }]
        : []),
      ...retryable.map((step) => ({
        title: `Retry ${retryLabel(step)}`,
        onAct: () => void retry(step),
      })),
      ...(writes() && !going() && props.detail.retention
        ? [
            props.detail.retention.kept
              ? { title: 'Stop keeping files', onAct: () => void keep(false) }
              : { title: 'Keep files', onAct: () => void keep(true) },
          ]
        : []),
      ...(commit && host && repository
        ? [
            {
              title: 'Open commit',
              onAct: () => {
                window.open(
                  `${host}/${repository}/commit/${commit}`,
                  '_blank',
                  'noopener',
                )
              },
            },
          ]
        : []),
      {
        title: 'Copy link',
        onAct: () =>
          void copyText(location.href).then((copied) =>
            overlays.notify(copied ? 'Link copied' : 'Could not copy the link'),
          ),
      },
      ...(hasLog()
        ? [
            {
              title: 'Download log',
              onAct: () =>
                saveText(
                  `build-${build().build_number}.log`,
                  logText(log.lines()),
                ),
            },
          ]
        : []),
    ]
  }

  const neighbours = useNeighbours(build)
  const beside = () => {
    const prev = neighbours.earlier()[0]
    const next = neighbours.next()
    return {
      prev: prev && {
        title: `#${prev.build_number}`,
        href: links.build(prev.id),
      },
      next: next && {
        title: `#${next.build_number}`,
        href: links.build(next.id),
      },
    }
  }
  const typical = createMemo(() => typicalRun(build(), neighbours.earlier()))
  const usual = createMemo(() =>
    build().status === 'running'
      ? usualSteps(build(), neighbours.earlier())
      : [],
  )
  const clock = () => (going() ? thisSecond() : nowSeconds())
  const left = () => pace(build(), typical(), clock())
  const drawn = createMemo(() =>
    timeline(
      steps(),
      build().started_at ?? undefined,
      going() ? thisSecond() : (build().finished_at ?? 0),
      usual(),
    ),
  )
  // A line of the log can be linked to: the address names step and line.
  const [search] = useSearchParams()
  const one = (value: string | Array<string> | undefined) =>
    Array.isArray(value) ? value[0] : value
  const linked = () => {
    const line = Number(one(search.line))
    return line > 0 ? { step: one(search.step) ?? '', line } : undefined
  }
  const lineOf = (step: string) => {
    const to = linked()
    return to?.step === step ? to.line : undefined
  }
  const lineHref = (step: string) => (n: number) =>
    `${links.build(buildId())}?${new URLSearchParams({ step, line: String(n) })}`

  /** The log a failed build leads with, and why it stopped. */
  const lead = createMemo(() => {
    if (!stopped()) return undefined
    const step = whole() ?? leadStep(steps())
    if (!step) return undefined
    const said = answer(hint, true)?.hint
    return {
      step,
      cause: leadCause(steps(), said?.cause) ?? failureLine(step),
    }
  })
  const keep = (on: boolean) =>
    runner.run(() => actions.keep.mutate(on), {
      done: on ? 'These files stay' : 'These files may be cleaned up',
      failed: 'Could not change that',
    })

  /** What else the board can say about how it went. */
  const extra = () => {
    const list = answer(files)?.artifacts ?? []
    const size = list.reduce((sum, file) => sum + (file.file_size ?? 0), 0)
    const at = drawn().findIndex((step) => step.state === 'run')
    const good = stopped() ? lastPassed(neighbours.earlier()) : undefined
    return [
      at !== -1 && `step ${at + 1} of ${drawn().length}`,
      list.length > 0 &&
        `${list.length} ${list.length === 1 ? 'file' : 'files'}, ${fileSize(size)}`,
      good &&
        `last passed #${good.build.build_number}, ${good.since} ${good.since === 1 ? 'build' : 'builds'} ago`,
    ].flatMap((each) => each || [])
  }
  const why = () => {
    if (stopped()) {
      const { failures = [], summary } = answer(tests, !going()) ?? {}
      const more = (summary?.failed ?? failures.length) - 1
      const first = failures[0]?.name
      if (!first) return lead()?.cause
      return more > 0
        ? `${first}, and ${more} more ${more === 1 ? 'test' : 'tests'}`
        : first
    }
    const count = releases().length
    if (build().status !== 'succeeded') return undefined
    const name = version(build())
    if (count === 0) return name
    return `${name ?? 'It'} is on ${count} store ${count === 1 ? 'track' : 'tracks'}`
  }
  const board = createMemo(() =>
    hero(
      build(),
      verdict(build(), steps(), props.detail.queue, clock()),
      typical(),
      why(),
      extra(),
      clock(),
    ),
  )
  const summary = () => {
    const found = answer(tests, !going())?.summary
    return found?.total ? found : undefined
  }

  // The step that matters is open until someone opens another: the one the
  // address names, the one it failed at, or the one that runs now.
  const [picked, setPicked] = createSignal<string | null>()
  const openStep = () => {
    const chosen = picked()
    if (chosen !== undefined) return chosen ?? undefined
    return (
      linked()?.step ??
      lead()?.step.name ??
      steps().findLast((step) => step.status === 'running')?.name
    )
  }
  const pick = (id: string | undefined) => setPicked(id ?? null)
  const stepLog = (id: string) => steps().find((step) => step.name === id)

  return (
    <Page
      crumbs={crumbs(build())}
      title={build().commit_title ?? `Build #${build().build_number}`}
      name={`#${build().build_number}`}
      progress={going() ? left()?.short : undefined}
      beside={beside()}
      board={
        <Board label="How it went">
          <Verdict
            state={board().state}
            share={board().share}
            big={board().big}
            small={board().small}
            title={board().title}
            why={board().why}
            facts={board().facts}
          >
            <Show when={summary()}>
              {(found) => (
                <Meter
                  label="Tests"
                  share={found().passed / found().total}
                  text={testsLine(found())?.text ?? ''}
                  end={
                    found().skipped ? `${found().skipped} skipped` : undefined
                  }
                  bad={found().failed > 0}
                />
              )}
            </Show>
          </Verdict>
          <Show when={drawn().length > 0}>
            <Track
              label="Steps"
              steps={drawn()}
              picked={openStep()}
              onPick={pick}
            />
          </Show>
        </Board>
      }
      about={version(build())}
      facts={facts(
        build(),
        build().status === 'succeeded'
          ? filesStay(props.detail.retention, nowSeconds())
          : undefined,
      )}
      side={
        <Around
          build={build()}
          earlier={neighbours.earlier()}
          typical={typical()}
        />
      }
      action={action()}
      menu={menu()}
    >
      <Show when={explanation()}>
        {(written) => (
          <Why
            explanation={written()}
            mayAsk={mayExplain()}
            asking={told.explain.isPending}
            onAsk={() => void explain()}
          />
        )}
      </Show>
      <Show when={answer(tests, !going())}>
        {(results) => <FailedTests results={results()} />}
      </Show>
      <Show when={build().status === 'succeeded'}>
        <Released releases={releases()} />
        <Files files={answer(files)?.artifacts ?? []} />
      </Show>
      <Show
        when={whole()}
        fallback={
          <Steps steps={drawn()} open={openStep()} onOpen={pick}>
            {(step, fold) => (
              <Show when={stepLog(step().id)}>
                {(shown) => (
                  <Log
                    of={`${buildId()}:${step().id}`}
                    title={shown().title}
                    state={stepState(shown().status)}
                    took={took(step().duration)}
                    lines={logLines(shown())}
                    live={shown().status === 'running'}
                    at={lineOf(step().id)}
                    lineHref={lineHref(step().id)}
                    onFold={fold}
                  />
                )}
              </Show>
            )}
          </Steps>
        }
      >
        {(all) => (
          <Log
            of={buildId()}
            title={all().title}
            state={stepState(all().status)}
            lines={logLines(all())}
            live={going()}
            at={lineOf('')}
            lineHref={lineHref('')}
          />
        )}
      </Show>
      <Show when={log.failed()}>
        <Empty
          title="The log did not load"
          action={{ verb: 'Try again', onAct: log.retry }}
        />
      </Show>
      <Show when={build().status !== 'succeeded'}>
        <Files files={answer(files)?.artifacts ?? []} />
      </Show>
      <Sheet
        open={rejectSheet.isOpen()}
        title={`Reject build #${build().build_number}`}
        verb="Reject"
        pending={actions.reject.isPending}
        error={rejectSheet.error(actions.reject, 'Could not reject the build')}
        onClose={rejectSheet.close}
        onDone={() => void reject()}
      >
        <Field
          kind="text"
          label="Reason"
          value={rejectSheet.draft()?.reason ?? ''}
          onChange={rejectSheet.field('reason')}
        />
      </Sheet>
    </Page>
  )
}

function useBuildQuery(id: string) {
  return useQuery(() => ({
    ...scoped(getBuildOptions({ client: client(), path: { build_id: id } })),
    refetchInterval: (query) =>
      query.state.data && isGoing(query.state.data.build)
        ? pollNow(GOING_POLL_MS)
        : false,
  }))
}

/** Another build is another page: nothing typed or opened carries over. */
export default function BuildScreen() {
  return (
    <DetailRoute param="buildId" ask={useBuildQuery}>
      {(detail) => (
        <Show
          when={isTester(session().role)}
          fallback={<BuildPage detail={detail()} />}
        >
          <Loading fallback={<Pending />}>
            <TesterBuild detail={detail()} />
          </Loading>
        </Show>
      )}
    </DetailRoute>
  )
}
