// One build: where it stands, its steps on one time axis with the log of
// the step that matters, and the files it produced.
import type {
  Artifact,
  Build,
  BuildDetailResponse,
  BuildTestSummary,
} from '@oore/client/models'
import {
  getBuildFailureHintOptions,
  getBuildOptions,
  listArtifactsOptions,
  listReleasesOptions,
} from '@oore/client/solid-query'
import { useLocation, useNavigate, useSearchParams } from '@solidjs/router'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, createSignal, For, lazy, Loading, Show } from 'solid-js'
import { useBuildActions } from '../data/build-actions'
import { sizeChange } from '../data/build-quality'
import { usePeople } from '../data/people'
import { useBuildQuality } from '../data/use-build-quality'
import { useBuildLog } from '../data/build-log'
import { stands } from '../data/board'
import {
  appOf,
  filesStay,
  inWords,
  isGoing,
  personOf,
  ranOver,
  verdict,
} from '../data/builds'
import { installFor, installs, thisDevice } from '../data/installs'
import { optional, scoped, when } from '../data/cache'
import { client } from '../data/client'
import { copyText, fileSize, saveText } from '../data/files'
import { links } from '../data/links'
import { pollNow } from '../data/live'
import { pace, typicalRun, usualSteps } from '../data/pace'
import { can, isTester } from '../data/permissions'
import { useRehearsal } from '../data/readiness'
import { refresh } from '../data/refresh'
import { session } from '../data/session'
import { useBuildTests, useExplanation } from '../data/use-explanation'
import { useNeighbours } from '../data/use-neighbours'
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
import { ago, nowSeconds, thisSecond } from '../data/time'
import { answer } from '../data/answer'
import {
  Button,
  Empty,
  Field,
  Log,
  Meter,
  Mono,
  Page,
  Pending,
  Row,
  Section,
  Sheet,
  Steps,
  useOverlays,
  type Act,
  type Crumb,
  type Fact,
  type MenuItem,
} from '../kit'
import { Analysis } from './build-analysis'
import { TesterNotes, useNoteSheet } from './build-notes'
import { ShareLink, useTesters } from './build-share'
import { FailedTests, Why } from './build-why'
import { DetailRoute } from './detail-route'
import { InStores } from './in-stores'
import { Findings } from './readiness'
import { RunsSection } from './runs-section'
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
const RELEASES = 200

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

function facts(
  build: Build,
  lasted: string | undefined,
  stay: string | undefined,
  /** The build it takes its files from, when it repeats part of one. */
  source: { number: number | undefined; href: string } | undefined,
): Array<Fact> {
  const ref = build.branch ?? build.trigger_ref
  const by = personOf(build)
  const how = inWords(build.trigger_event ?? build.trigger_type)
  const ended = build.finished_at
  return [
    { label: 'Version', value: version(build) },
    { label: 'Change', value: build.commit_title },
    {
      label: 'Commit',
      value: build.commit_sha && <Mono>{build.commit_sha.slice(0, SHA)}</Mono>,
    },
    { label: 'Branch', value: ref && <Mono>{ref}</Mono> },
    { label: 'By', value: by ? `${by}, ${how}` : how },
    {
      label: 'Retry of',
      value: source && (
        <a href={source.href}>
          {source.number ? `#${source.number}` : 'An earlier build'}
        </a>
      ),
    },
    {
      label: 'Repeats',
      value:
        source &&
        [...new Set((build.retry_steps ?? []).map(retryLabel))].join(', '),
    },
    { label: 'Machine', value: build.context?.runner_name },
    { label: 'Took', value: lasted },
    { label: 'Ended', value: ended && ago(nowSeconds() - ended) },
    { label: 'Kept', value: stay },
  ].flatMap((fact) =>
    fact.value ? [{ label: fact.label, value: fact.value }] : [],
  )
}

function Files(props: {
  files: Array<Artifact>
  /** How a file changed in size, when it did. */
  changed: (fileId: string) => string | undefined
}) {
  const { openingId, open } = useArtifactOpen()
  const device = thisDevice()
  // On a phone, the file made for it installs instead of downloading.
  const mine = () => installFor(props.files, device, nowSeconds())
  return (
    <Show when={props.files.length > 0}>
      <Section title="Files">
        <For each={props.files} keyed={(file) => file.id}>
          {(file) => {
            const pending = () => openingId() === file().id
            return (
              <Row
                title={file().name}
                meta={props.changed(file().id)}
                press={{
                  verb: `Download ${file().name}`,
                  pending: pending(),
                  onAct: () => void open(file(), 'download'),
                }}
                end={
                  file().file_size
                    ? { text: fileSize(file().file_size ?? 0) }
                    : undefined
                }
              >
                <Show when={mine()?.id === file().id}>
                  <Button
                    primary
                    pending={pending()}
                    onClick={() => void open(file(), 'install')}
                  >
                    Install
                  </Button>
                </Show>
              </Row>
            )
          }}
        </For>
      </Section>
    </Show>
  )
}

function Tests(props: { summary: BuildTestSummary }) {
  return (
    <Section title="Tests">
      <Meter
        label="Passed"
        share={
          (props.summary.total - props.summary.failed) / props.summary.total
        }
        text={`${props.summary.passed} of ${props.summary.total}`}
        end={
          props.summary.skipped ? `${props.summary.skipped} skipped` : undefined
        }
        rest={props.summary.failed > 0 ? 'bad' : undefined}
      />
    </Section>
  )
}

function BuildPage(props: { detail: BuildDetailResponse }) {
  const navigate = useNavigate()
  const location = useLocation()
  /** Another build opens beside the list this one is beside. */
  const linkTo = (id: string) => links.beside(location, links.build(id))
  const overlays = useOverlays()
  const runner = useActionRunner()
  const people = usePeople()
  const build = () => props.detail.build
  const buildId = () => build().id
  const projectId = createMemo(() => build().project_id)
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
        query: { project_id: projectId(), limit: RELEASES },
      }),
    ),
  )
  // The page does not wait for what stands beside it.
  const releases = () =>
    released.isSuccess ? (answer(released)?.releases ?? []) : []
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
    navigate(linkTo(next.id))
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
      ...(testers.offers()
        ? [{ title: 'Send to testers', onAct: testers.open }]
        : []),
      ...(writes() && installable()
        ? [
            {
              title: 'Make install link',
              onAct: () => {
                setLinking(true)
              },
            },
          ]
        : []),
      ...(build().status === 'succeeded'
        ? [{ title: 'Write a note', onAct: notes.open }]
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
          void copyText(
            new URL(links.build(buildId()), window.location.href).href,
          ).then((copied) =>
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
  const source = () => {
    const id = build().source_build_id
    return id
      ? {
          number: neighbours.earlier().find((each) => each.id === id)
            ?.build_number,
          href: linkTo(id),
        }
      : undefined
  }
  const beside = () => {
    const prev = neighbours.earlier()[0]
    const next = neighbours.next()
    return {
      prev: prev && {
        title: `#${prev.build_number}`,
        href: linkTo(prev.id),
      },
      next: next && {
        title: `#${next.build_number}`,
        href: linkTo(next.id),
      },
    }
  }
  const typical = createMemo(() => typicalRun(build(), neighbours.earlier()))
  const usual = createMemo(() => usualSteps(build(), neighbours.earlier()))
  const clock = () => (going() ? thisSecond() : nowSeconds())
  const left = () => pace(build(), typical(), clock())
  const drawn = createMemo(() =>
    timeline(
      steps(),
      build().started_at ?? undefined,
      going() ? thisSecond() : (build().finished_at ?? 0),
      usual(),
      going(),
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
  const lineHref = (step: string) => (n: number) => {
    const words = new URLSearchParams(location.search)
    words.set('step', step)
    words.set('line', String(n))
    return `${location.pathname}?${words}`
  }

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
  const quality = useBuildQuality(buildId, () => build().status === 'succeeded')
  const rehearsed = useRehearsal(
    buildId,
    () => build().rehearsal === true && !going(),
  )
  const testers = useTesters(build, writes)
  const notes = useNoteSheet(build)
  const [linking, setLinking] = createSignal(false)
  const installable = () =>
    (answer(files)?.artifacts ?? []).some((file) =>
      installs(file, nowSeconds()),
    )
  const keep = (on: boolean) =>
    runner.run(() => actions.keep.mutate(on), {
      done: on ? 'These files stay' : 'These files may be cleaned up',
      failed: 'Could not change that',
    })

  /** Who said no to it, and why. */
  const rejected = () => {
    const said = build().approval
    if (said?.state !== 'rejected') return undefined
    const by = said.decided_by && people.named(said.decided_by)
    return [by, said.reason].filter(Boolean).join(': ') || undefined
  }
  const why = () => {
    const over = ranOver(build()) ?? rejected()
    if (over) return over
    if (stopped()) {
      const { failures = [], summary } = answer(tests, !going()) ?? {}
      const more = (summary?.failed ?? failures.length) - 1
      const first = failures[0]?.name
      if (!first) return lead()?.cause
      return more > 0
        ? `${first}, and ${more} more ${more === 1 ? 'test' : 'tests'}`
        : first
    }
    return build().status === 'succeeded'
      ? (build().commit_title ?? undefined)
      : undefined
  }
  const says = createMemo(() =>
    stands(
      build(),
      verdict(build(), steps(), props.detail.queue, clock()),
      typical(),
      why(),
      clock(),
    ),
  )
  /** A running build says what it builds, and when that will be ready. */
  const sentence = () =>
    going()
      ? [build().commit_title, says().why].filter(Boolean).join('. ')
      : says().why
  const summary = () => {
    const found = answer(tests, !going())?.summary
    return found?.total ? found : undefined
  }

  // The step that matters is open until someone opens another: the one the
  // address names, the one it failed at, the one that runs now, or the last one.
  const [picked, setPicked] = createSignal<string | null>()
  const openStep = () => {
    const chosen = picked()
    if (chosen !== undefined) return chosen ?? undefined
    return (
      linked()?.step ??
      lead()?.step.name ??
      (
        steps().findLast((step) => step.status === 'running') ??
        steps().findLast((step) => step.lines.length > 0)
      )?.name
    )
  }
  const pick = (id: string | undefined) => setPicked(id ?? null)
  const stepLog = (id: string) => steps().find((step) => step.name === id)

  return (
    <Page
      crumbs={crumbs(build())}
      title={says().title}
      name={`#${build().build_number}`}
      progress={going() ? left()?.short : undefined}
      beside={beside()}
      why={sentence()}
      about="Build"
      facts={facts(
        build(),
        says().took,
        build().status === 'succeeded'
          ? filesStay(props.detail.retention, nowSeconds())
          : undefined,
        source(),
      )}
      side={
        <>
          <Files
            files={answer(files)?.artifacts ?? []}
            changed={(id) => sizeChange(quality.sizes(), id)}
          />
          <testers.Beside />
          <Show when={summary()}>{(found) => <Tests summary={found()} />}</Show>
          <RunsSection
            runs={[build(), ...neighbours.earlier()]}
            most={AROUND}
          />
          <InStores releases={releases()} buildId={buildId()} />
        </>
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
      <Findings title="Release rehearsal" items={rehearsed()} />
      <TesterNotes buildId={buildId()} action={notes.act()} />
      <Show when={answer(tests, !going())}>
        {(results) => <FailedTests results={results()} />}
      </Show>
      <Show
        when={whole()}
        fallback={
          <Steps steps={drawn()} open={openStep()} onOpen={pick}>
            {(step) => (
              <Show when={stepLog(step().id)}>
                {(shown) => (
                  <Log
                    of={`${buildId()}:${step().id}`}
                    title={shown().title}
                    state={stepState(shown().status)}
                    lines={logLines(shown())}
                    live={shown().status === 'running'}
                    at={lineOf(step().id)}
                    lineHref={lineHref(step().id)}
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
      <Analysis found={quality.analysis()} />
      <testers.Sheet />
      <notes.Sheet />
      <ShareLink
        open={linking()}
        build={build()}
        files={answer(files)?.artifacts ?? []}
        onClose={() => setLinking(false)}
      />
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
