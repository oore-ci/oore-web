// One build: where it stands, its steps on one time axis with the log of
// the step that matters, and the files it produced.
import type { Artifact, Build, BuildDetailResponse } from '@oore/client/models'
import {
  getBuildFailureHintOptions,
  getBuildOptions,
  listArtifactsOptions,
  listReleasesOptions,
} from '@oore/client/solid-query'
import { useNavigate, useSearchParams } from '@solidjs/router'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, For, lazy, Loading, Show } from 'solid-js'
import { useBuildActions } from '../data/build-actions'
import { useBuildLog } from '../data/build-log'
import {
  buildTitle,
  filesStay,
  inWords,
  isGoing,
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
import { testsLine, type TestsLine } from '../data/tests'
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
  type StepLog,
} from '../data/steps'
import { ago, nowSeconds, thisSecond } from '../data/time'
import { answer } from '../data/answer'
import {
  Bad,
  Button,
  Empty,
  Field,
  Log,
  Mono,
  Page,
  Pending,
  Row,
  Section,
  Sheet,
  Steps,
  took,
  useOverlays,
  type Act,
  type Crumb,
  type Fact,
  type MenuItem,
} from '../kit'
import { FailedTests, Why } from './build-why'
import { DetailRoute } from './detail-route'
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

function crumbs(build: Build): Array<Crumb> {
  return [
    {
      title: build.context?.project_name ?? 'App',
      href: links.app(build.project_id),
    },
    ...(build.context?.pipeline_name
      ? [
          {
            title: [build.context.pipeline_name, build.workflow]
              .filter(Boolean)
              .join(' · '),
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

function facts(
  build: Build,
  tests: TestsLine | undefined,
  stay: string | undefined,
): Array<Fact> {
  const ref = build.branch ?? build.trigger_ref
  const commit = [build.commit_sha?.slice(0, SHA), ref].filter(Boolean)
  const by = [
    build.commit_author ?? build.trigger_actor,
    inWords(build.trigger_event ?? build.trigger_type),
  ].filter(Boolean)
  return [
    { label: 'Version', value: version(build) },
    {
      label: 'Commit',
      value: commit.length > 0 ? <Mono>{commit.join(' · ')}</Mono> : undefined,
    },
    { label: 'Started by', value: by.join(' · ') },
    { label: 'Runner', value: build.context?.runner_name },
    {
      label: 'Tests',
      value: tests?.failed ? <Bad>{tests.text}</Bad> : tests?.text,
    },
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
      <Section title="Files">
        <For each={props.files} keyed={(file) => file.id}>
          {(file) => (
            <Row
              title={file().name}
              meta={file().file_size ? fileSize(file().file_size ?? 0) : ''}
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

function Released(props: { buildId: string }) {
  const listed = useQuery(() =>
    optional(
      listReleasesOptions({
        client: client(),
        query: { build_id: props.buildId },
      }),
    ),
  )
  const releases = () => answer(listed)?.releases ?? []
  return (
    <Show when={releases().length > 0}>
      <Section title="Released">
        <For each={releases()} keyed={(release) => release.id}>
          {(release) => <ReleaseRow release={release()} by="store" />}
        </For>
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
  const tests = useBuildTests(buildId, () => !going())
  const why = useExplanation(buildId, stopped, () => build().finished_at)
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

  const explanation = () => answer(why.found, stopped())
  const mayExplain = () => writes() && why.offered()
  const explain = () =>
    runner.run(() => why.explain.mutate(true), {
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
    if (build().status === 'succeeded') return undefined
    return {
      verb: 'Run again',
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
      ...(writes() && build().status === 'succeeded'
        ? [{ title: 'Run again', onAct: () => void runAgain() }]
        : []),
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
  const passed = createMemo(() =>
    stopped() ? lastPassed(neighbours.earlier()) : undefined,
  )
  const typical = createMemo(() => typicalRun(build(), neighbours.earlier()))
  const usual = createMemo(() =>
    build().status === 'running'
      ? usualSteps(build(), neighbours.earlier())
      : [],
  )
  const left = () => pace(build(), typical(), thisSecond())
  const state = () => {
    const now = verdict(
      build(),
      steps(),
      props.detail.queue,
      going() ? thisSecond() : nowSeconds(),
    )
    const time = going() ? left()?.text : undefined
    return time
      ? { ...now, meta: [time, now.meta].filter(Boolean).join(' · ') }
      : now
  }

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

  const cause = (step: StepLog) => {
    const said = answer(hint, stopped())?.hint
    if (said && (!said.step || said.step === step.name)) return said.cause
    return failureLine(step)
  }
  const stepLog = (id: string) => steps().find((step) => step.name === id)

  return (
    <Page
      crumbs={crumbs(build())}
      title={build().commit_title ?? `Build #${build().build_number}`}
      name={`#${build().build_number}`}
      progress={going() && left()?.percent ? `${left()?.percent}%` : undefined}
      beside={beside()}
      state={state()}
      facts={facts(
        build(),
        testsLine(answer(tests, !going())?.summary),
        build().status === 'succeeded'
          ? filesStay(props.detail.retention, nowSeconds())
          : undefined,
      )}
      action={action()}
      menu={menu()}
    >
      <Show when={build().status === 'succeeded'}>
        <Files files={answer(files)?.artifacts ?? []} />
        <Released buildId={buildId()} />
      </Show>
      <Show when={lead()}>
        {(first) => (
          <Log
            of={`${buildId()}:lead`}
            title={first().step.title}
            state={stepState(first().step.status)}
            took={
              first().step.result
                ? took(first().step.result?.duration_ms ?? 0)
                : undefined
            }
            cause={first().cause}
            lines={logLines(first().step)}
            at={lineOf(first().step.name)}
            lineHref={lineHref(first().step.name)}
          />
        )}
      </Show>
      <Show when={passed()}>
        {(good) => (
          <Section title="Last passed">
            <Row
              state="ok"
              title={buildTitle(good().build)}
              meta={ago(
                nowSeconds() -
                  (good().build.finished_at ?? good().build.updated_at),
              )}
              href={links.build(good().build.id)}
            >
              {good().since === 1
                ? '1 build ago'
                : `${good().since} builds ago`}
            </Row>
          </Section>
        )}
      </Show>
      <Show when={explanation()}>
        {(written) => (
          <Why
            explanation={written()}
            mayAsk={mayExplain()}
            asking={why.explain.isPending}
            onAsk={() => void explain()}
          />
        )}
      </Show>
      <Show when={answer(tests, !going())}>
        {(results) => <FailedTests results={results()} />}
      </Show>
      <Steps
        of={buildId()}
        steps={timeline(
          steps(),
          build().started_at ?? undefined,
          going() ? thisSecond() : (build().finished_at ?? 0),
          usual(),
        )}
        open={
          linked() && !lineOf(lead()?.step.name ?? '')
            ? linked()?.step
            : undefined
        }
        shut={lead() !== undefined}
      >
        {(step) => (
          <Show when={stepLog(step().id)}>
            {(shown) => (
              <Show
                when={shown().lines.length > 0}
                fallback={
                  <Show
                    when={log.failed()}
                    fallback={
                      <Show when={!log.loading() && !going()}>
                        <Empty title="This step wrote nothing" />
                      </Show>
                    }
                  >
                    <Empty
                      title="The log did not load"
                      action={{ verb: 'Try again', onAct: log.retry }}
                    />
                  </Show>
                }
              >
                <Log
                  of={`${buildId()}:${step().id}`}
                  title={shown().title}
                  state={stepState(shown().status)}
                  took={took(step().duration)}
                  cause={cause(shown())}
                  lines={logLines(shown())}
                  live={shown().status === 'running'}
                  at={lineOf(step().id)}
                  lineHref={lineHref(step().id)}
                />
              </Show>
            )}
          </Show>
        )}
      </Steps>
      <Show when={lead() ? undefined : whole()}>
        {(all) => (
          <Log
            of={buildId()}
            title={all().title}
            state={stepState(all().status)}
            cause={cause(all())}
            lines={logLines(all())}
            live={going()}
            at={lineOf('')}
            lineHref={lineHref('')}
          />
        )}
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
