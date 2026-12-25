// One build: how it stands, then a tab each for what it is, its log, its
// tests, its files and where it was sent.
import type { Build, BuildDetailResponse } from '@oore/client/models'
import {
  getBuildFailureHintOptions,
  getBuildOptions,
  listArtifactsOptions,
  listReleasesOptions,
} from '@oore/client/solid-query'
import { useLocation, useNavigate, useSearchParams } from '@solidjs/router'
import { useQuery } from '@tanstack/solid-query'
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  lazy,
  Loading,
  Show,
  untrack,
} from 'solid-js'
import { useBuildActions } from '../data/build-actions'
import { useAppRole } from '../data/promotion-actions'
import {
  branchOf,
  shortSha,
  statusNote,
  statusWord,
  versionText,
} from '../data/build-cells'
import { sizeChange, worstOf } from '../data/build-quality'
import { usePeople } from '../data/people'
import { useBuildQuality } from '../data/use-build-quality'
import { useBuildLog } from '../data/build-log'
import { atStep, stands } from '../data/board'
import { calledOff } from '../data/called-off'
import {
  appOf,
  buildState,
  filesStay,
  isGoing,
  listState,
  verdict,
} from '../data/builds'
import { installFor, installs, thisDevice } from '../data/installs'
import { optional, scoped, when } from '../data/cache'
import { client } from '../data/client'
import { copyText, saveText } from '../data/files'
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
  leadIsEnough,
  leadStep,
  logLines,
  logText,
  looseLog,
  quotedLine,
  readLog,
  releasesOf,
  retryLabel,
  type ReleaseTo,
  stepState,
  timeline,
  type LogSpot,
} from '../data/steps'
import { leadFirst } from '../data/tests'
import { nowSeconds, thisSecond } from '../data/time'
import { answer, coming } from '../data/answer'
import { useNoRunner } from '../data/use-no-runner'
import { forColleague, whyFailed } from '../data/why-failed'
import {
  Callout,
  Columns,
  Empty,
  Field,
  Log,
  Page,
  Pending,
  Section,
  Sheet,
  Steps,
  Tabs,
  useOverlays,
  Values,
  type Act,
  type LogMark,
  type MenuItem,
  type Tab,
} from '../kit'
import { Analysis } from './build-analysis'
import { TesterNotes, useNoteSheet } from './build-notes'
import { Apps, facts, Files, SentTo, Tests } from './build-parts'
import { ShareLink, useTesters } from './build-share'
import { FailedTests, Said, Why } from './build-why'
import { DetailRoute } from './detail-route'
import { InStores } from './in-stores'
import { BuildUse } from './version-use'
import { Findings } from './readiness'
import { ReleaseNotes } from './release-notes'
import { ReleaseStage } from './release-stage'
import { RunsSection } from './runs-section'
import {
  offered,
  useActionRunner,
  useArtifactOpen,
  useSheetDraft,
  useTabParam,
} from './screen-helpers'

const TesterBuild = lazy(() =>
  import('./tester-build').then((module) => ({ default: module.TesterBuild })),
)

const GOING_POLL_MS = 5000
/** Runs of the pipeline drawn beside the build. */
const AROUND = 20
const RELEASES = 200

const TABS = [
  'summary',
  'logs',
  'tests',
  'analyzer',
  'artifacts',
  'release',
] as const

function BuildPage(props: { detail: BuildDetailResponse }) {
  const navigate = useNavigate()
  const location = useLocation()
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
  // The address names the step of the log that is read, and lines in it.
  const [search] = useSearchParams()
  const one = (value: string | Array<string> | undefined) =>
    Array.isArray(value) ? value[0] : value
  const [nudged, setNudged] = createSignal(0)
  const mark = createMemo((): (LogMark & LogSpot) | undefined => {
    nudged()
    const [line, to] = (one(search.line) ?? '').split('-').map(Number)
    return line > 0
      ? {
          step: one(search.step) ?? '',
          line,
          to: to > line ? to : undefined,
        }
      : undefined
  })
  const [tab, setTab] = useTabParam(TABS, untrack(mark) ? 'logs' : 'summary')
  const explanation = () => answer(told.found, stopped())
  const failures = () => answer(tests, !going())?.failures ?? []
  const log = useBuildLog(
    build,
    () => tab() === 'logs' || (tab() === 'tests' && failures().length > 0),
    (lines) =>
      leadIsEnough(readLog(lines, build().step_results ?? []).steps, {
        hint: answer(hint, true)?.hint,
        test: leadFirst(failures())[0],
        quotes: (explanation()?.relevant_lines?.length ?? 0) > 0,
      }),
    () => refresh('Builds'),
  )
  const hasLog = createMemo(() => log.any())
  const actions = useBuildActions(buildId)

  const read = createMemo(() =>
    readLog(log.lines(), build().step_results ?? []),
  )
  const steps = () => read().steps
  /** The parts of the log somebody can open. */
  const logs = () => {
    const all = whole()
    return all ? [all] : steps()
  }
  // A log that names no steps is shown whole.
  const whole = createMemo(() =>
    steps().every((step) => step.lines.length === 0) && read().loose.length > 0
      ? looseLog(read().loose, build().status)
      : undefined,
  )
  // A developer may only watch this app. Owners and admins never do.
  const role = useAppRole(
    () => build().project_id,
    () => session().role === 'developer',
  )
  const writes = () =>
    can(session().role, 'builds:write') && role() !== 'viewer'
  const waitsForApproval = () => build().approval?.state === 'pending'

  const rejectSheet = useSheetDraft<{ reason: string }>(actions.reject)

  const open = (next: Build, said: string) => {
    overlays.notify(said)
    navigate(links.build(next.id))
  }
  const queued = (next: Build) =>
    `${appOf(build()).name} #${next.build_number} queued`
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
    if (made) open(made.build, queued(made.build))
  }
  const retry = async (step: string) => {
    const made = await runner.run(() => actions.retryStep.mutate(step), {
      failed: `Could not retry the ${retryLabel(step)}`,
    })
    if (made) open(made.build, queued(made.build))
  }
  /** Sends the files a rehearsal checked to the stores, for real. */
  const release = async ({ step, to }: ReleaseTo) => {
    const made = await runner.confirmAndRun(
      {
        title: `Release build #${build().build_number}?`,
        consequence: `The files this rehearsal checked go to ${to}.`,
        verb: 'Release',
      },
      () => actions.retryStep.mutate(step),
      { failed: 'Could not release the build' },
    )
    if (made) open(made.build, queued(made.build))
  }
  const approve = () =>
    void runner.run(() => actions.approve.mutate(), {
      done: 'Approved',
      failed: 'Could not approve the build',
    })
  const download = async () => {
    const name = `build-${build().build_number}.log`
    const lines = await runner.run(log.all, {
      failed: 'Could not read the log',
    })
    if (lines) saveText(name, logText(lines))
  }
  const reject = async () => {
    const draft = rejectSheet.draft()
    if (!draft) return
    await rejectSheet.submit(
      () => actions.reject.mutate(draft.reason),
      () => overlays.notify('Rejected'),
    )
  }

  const mayExplain = () => writes() && told.offered()
  const asking = () => told.explain.isPending
  /**
   * `asking` is read first: read after the explanation, its end draws the
   * buttons beside this one again, and they lose the keyboard.
   */
  const mayAsk = createMemo(
    () => !asking() && !explanation() && stopped() && mayExplain(),
  )
  const explain = () =>
    runner.run(() => told.explain.mutate(true), {
      failed: 'Could not explain the build',
    })

  /** The file made for the phone the page is open on. */
  const artifacts = () => answer(files)?.artifacts ?? []
  const mine = () => installFor(artifacts(), thisDevice(), nowSeconds())
  const phone = useArtifactOpen()
  const again = (): Act | undefined => {
    if (waitsForApproval()) {
      return build().approval?.can_decide
        ? { verb: 'Reject', onAct: () => rejectSheet.open({ reason: '' }) }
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
      verb: 'Re-run',
      icon: 'again',
      plain: build().status === 'succeeded',
      pending: actions.runAgain.isPending,
      onAct: () => void runAgain(),
    }
  }
  const retryable = () => (writes() ? (props.detail.retryable_steps ?? []) : [])
  /** A rehearsal's uploads are its release, not a retry. */
  const mayRelease = () => (build().rehearsal ? releasesOf(retryable()) : [])
  /** Once every check passed, releasing is what comes next. */
  const leads = () => build().status === 'succeeded' && mayRelease().length > 0
  const first = (): Act | undefined => {
    if (waitsForApproval()) {
      return build().approval?.can_decide
        ? {
            verb: 'Approve',
            pending: actions.approve.isPending,
            onAct: approve,
          }
        : undefined
    }
    if (leads()) {
      return {
        verb: 'Release',
        pending: actions.retryStep.isPending,
        onAct: () => void release(mayRelease()[0]),
      }
    }
    const file = mine()
    return (
      file && {
        verb: 'Install',
        icon: 'install',
        pending: phone.openingId() === file.id,
        onAct: () => void phone.open(file, 'install'),
      }
    )
  }
  const menu = (): Array<MenuItem> => {
    const commit = build().commit_sha
    const host = build().context?.repository_host_url
    const repository = build().context?.repository_full_name
    return [
      ...(waitsForApproval() && writes()
        ? [{ title: 'Cancel build', onAct: () => void cancel() }]
        : []),
      ...(mayAsk()
        ? [{ title: 'Explain with AI', onAct: () => void explain() }]
        : []),
      ...mayRelease()
        .slice(leads() ? 1 : 0)
        .map((each) => ({
          title: `Release to ${each.to}`,
          onAct: () => void release(each),
        })),
      ...(build().rehearsal ? [] : retryable()).map((step) => ({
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
          void copyText(absolute(here())).then((copied) =>
            overlays.notify(copied ? 'Link copied' : 'Could not copy the link'),
          ),
      },
      ...(stopped()
        ? [{ title: 'Copy for a colleague', onAct: () => void tell() }]
        : []),
      ...(hasLog()
        ? [
            {
              title: 'Download log',
              onAct: () => void download(),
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
          href: links.build(id),
        }
      : undefined
  }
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
  const markIn = (step: string) => {
    const to = mark()
    return to?.step === step ? to : undefined
  }
  const logHref = (step: string | undefined, at?: LogMark) => {
    const words = new URLSearchParams({ tab: 'logs' })
    if (step) words.set('step', step)
    if (at) words.set('line', at.to ? `${at.line}-${at.to}` : `${at.line}`)
    return `${links.build(buildId())}?${words}`
  }
  const lineHref = (step: string) => (line: number) => logHref(step, { line })
  const stay = { replace: true, scroll: false }
  const markLines = (step: string) => (at: LogMark) =>
    navigate(logHref(step, at), stay)

  /** Why it stopped, whose fault that looks like, and where the log says so. */
  const cause = createMemo(() =>
    stopped()
      ? whyFailed({
          build: build(),
          steps: logs(),
          read: !log.loading(),
          hint: answer(hint, true)?.hint,
          tests: tests.data,
          earlier: neighbours.known(),
        })
      : undefined,
  )
  const quality = useBuildQuality(buildId, () => build().status === 'succeeded')
  const rehearsed = useRehearsal(
    buildId,
    () => build().rehearsal === true && !going(),
  )
  const testers = useTesters(build, writes)
  const notes = useNoteSheet(build)
  const [linking, setLinking] = createSignal(false)
  const installable = () =>
    artifacts().some((file) => installs(file, nowSeconds()))
  const keep = (on: boolean) =>
    runner.run(() => actions.keep.mutate(on), {
      done: on ? 'These files stay' : 'These files may be cleaned up',
      failed: 'Could not change that',
    })

  const off = () => calledOff(build(), props.detail.events, people.named)
  const noRunner = useNoRunner(() => going() && build().status === 'queued')
  const verdictNow = () =>
    verdict(build(), steps(), props.detail.queue, clock())
  const says = createMemo(() =>
    stands(
      build(),
      verdictNow(),
      typical(),
      off(),
      clock(),
      atStep(drawn(), usual()),
    ),
  )
  /** It was still going while this page was open, and has ended since. */
  const watched = createMemo((prev?: { going: boolean; ended: boolean }) => ({
    going: going(),
    ended: prev !== undefined && (prev.ended || (prev.going && !going())),
  }))
  const ended = () => watched().ended && !going()
  const summary = () => {
    const found = answer(tests, !going())?.summary
    return found?.total ? found : undefined
  }

  // The step that matters is open until someone opens another: the one the
  // address names, the one it failed at, the one that runs now, or the last
  // one. Who reads back in a step that runs keeps it when the next one starts.
  const [held, setHeld] = createSignal<string>()
  const runs = () => steps().findLast((step) => step.status === 'running')?.name
  const openStep = () => {
    // Which step runs is in the log: none is open until it has been read.
    if (going() && log.loading()) return undefined
    const named = held() ?? one(search.step)
    if (named && steps().some((step) => step.name === named)) return named
    return (
      (stopped()
        ? (cause()?.at?.step ?? leadStep(steps())?.name)
        : undefined) ??
      runs() ??
      steps().findLast((step) => step.lines.length > 0)?.name ??
      steps().at(-1)?.name
    )
  }
  const pick = (id: string) => {
    setHeld(undefined)
    navigate(logHref(id === runs() ? undefined : id), stay)
  }
  const onLatest = () => {
    const now = runs()
    return now && now !== openStep() ? () => pick(now) : undefined
  }
  const stepLog = (id: string) => steps().find((step) => step.name === id)

  const changed = (id: string) => sizeChange(quality.sizes(), id)
  const sent = () =>
    releases().filter((release) => release.build_id === buildId())
  const results = () => answer(tests, !going()) ?? undefined
  /** Asked for and not answered, which is not the same as none. */
  const unread = () => !going() && tests.isSuccess && tests.data === null
  const found = () => quality.analysis()?.analysis?.counts
  /** The build may have no tests or files; that is known once all answered. */
  const shown = () =>
    [tests, files, released].some(coming) || quality.asking()
      ? tab()
      : offered(tabs(), tab())

  const Summary = () => (
    <Columns
      side={
        <>
          <Values
            title="Details"
            facts={facts(
              build(),
              people.named,
              build().status === 'succeeded'
                ? filesStay(props.detail.retention, nowSeconds())
                : undefined,
              source(),
            )}
          />
          <BuildUse projectId={projectId()} releases={sent()} />
          <testers.Beside />
        </>
      }
    >
      {/* What the page has at once comes first: what lands later must not
          push Install away from under a finger. */}
      <Apps files={artifacts()} changed={changed} />
      <SentTo releases={sent()} />
      <Findings title="Release rehearsal" items={rehearsed()} />
      <TesterNotes buildId={buildId()} action={notes.act()} />
      <RunsSection runs={[build(), ...neighbours.earlier()]} most={AROUND} />
      <Show when={build().version_name}>
        {(version) => (
          <ReleaseNotes
            projectId={projectId()}
            version={version()}
            edits={writes()}
          />
        )}
      </Show>
    </Columns>
  )

  const Logs = () => (
    <>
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
                    loading={log.loading()}
                    live={going() && shown().status === 'running'}
                    at={markIn(step().id)}
                    lineHref={lineHref(step().id)}
                    onMark={markLines(step().id)}
                    onHold={(on) => setHeld(on ? step().id : undefined)}
                    onLatest={onLatest()}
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
            at={markIn('')}
            lineHref={lineHref('')}
            onMark={markLines('')}
          />
        )}
      </Show>
      <Show when={log.failed()}>
        <Empty
          title="The log did not load"
          action={{ verb: 'Try again', onAct: log.retry }}
        />
      </Show>
      <Show when={!hasLog() && steps().length === 0 && !log.failed()}>
        <Show
          when={log.loading()}
          fallback={
            <Empty title={going() ? 'No log yet' : 'No log was kept'} />
          }
        >
          <Log of={buildId()} title="Log" state="none" lines={[]} loading />
        </Show>
      </Show>
    </>
  )

  const tabs = (): [Tab, Tab, ...Array<Tab>] => [
    { id: 'summary', title: 'Summary', body: () => <Summary /> },
    { id: 'logs', title: 'Logs', body: () => <Logs /> },
    ...(summary()
      ? [
          {
            id: 'tests',
            title: 'Tests',
            count: summary()?.failed
              ? `${summary()?.failed} failed`
              : summary()?.total,
            body: () => (
              <>
                <Show when={summary()}>
                  {(counted) => <Tests summary={counted()} />}
                </Show>
                <Show when={results()}>
                  {(all) => (
                    <FailedTests
                      results={all()}
                      steps={logs()}
                      lineHref={(at) => logHref(at.step, at)}
                    />
                  )}
                </Show>
              </>
            ),
          },
        ]
      : unread()
        ? [
            {
              id: 'tests',
              title: 'Tests',
              body: () => (
                <Empty
                  title="Tests did not load"
                  action={{
                    verb: 'Try again',
                    pending: tests.isFetching,
                    onAct: () => void tests.refetch(),
                  }}
                />
              ),
            },
          ]
        : []),
    ...(found()
      ? [
          {
            id: 'analyzer',
            title: 'Analyzer',
            count: found() && worstOf(found()),
            body: () => <Analysis found={quality.analysis()} />,
          },
        ]
      : []),
    ...(artifacts().length > 0
      ? [
          {
            id: 'artifacts',
            title: 'Artifacts',
            count: artifacts().length,
            body: () => <Files files={artifacts()} changed={changed} />,
          },
        ]
      : []),
    ...(sent().length > 0
      ? [
          {
            id: 'release',
            title: 'Release',
            count: sent().length,
            body: () => (
              <>
                <Section>
                  <For each={sent()} keyed={(release) => release.id}>
                    {(release) => (
                      <ReleaseStage release={release()} app={false} />
                    )}
                  </For>
                </Section>
                <InStores releases={releases()} buildId={buildId()} />
              </>
            ),
          },
        ]
      : []),
  ]
  /** The page as it is open now: its tab, and in the log its step and lines. */
  const here = () => {
    if (tab() === 'logs') return logHref(openStep(), markIn(openStep() ?? ''))
    const path = links.build(buildId())
    return tab() === 'summary' ? path : `${path}?tab=${tab()}`
  }
  const absolute = (path: string) => new URL(path, window.location.href).href
  const whyHref = () => {
    const at = cause()?.at
    return logHref(at?.step ?? openStep(), at)
  }
  // Asked for while the log is still on its way: which line it is follows, if
  // the reader has not gone elsewhere by then.
  let owed: string | undefined
  createEffect(
    () => ({
      to: log.loading() ? undefined : whyHref(),
      here: location.pathname + location.search,
    }),
    ({ to, here: now }) => {
      if (!owed || !to) return
      if (now === owed) navigate(to, stay)
      owed = undefined
    },
  )
  const openLog = () => {
    const to = whyHref()
    owed = log.loading() ? to : undefined
    // Already there: the log goes back to the line that was left.
    if (location.pathname + location.search === to) {
      setNudged((count) => count + 1)
      return
    }
    setHeld(undefined)
    navigate(to, { scroll: false })
  }
  const tell = async () => {
    const text = forColleague(
      appOf(build()).name,
      build(),
      verdictNow().text,
      cause()?.brief,
      absolute(whyHref()),
    )
    overlays.notify((await copyText(text)) ? 'Copied' : 'Could not copy it')
  }
  const boxActs = (): Array<Act> | undefined => {
    if (stopped()) {
      return [
        { verb: 'Open the log', onAct: openLog },
        ...(mayAsk()
          ? [{ verb: 'Explain with AI', onAct: () => void explain() }]
          : []),
      ]
    }
    const next = build().superseded_by
    if (next && !going()) {
      return [
        { verb: `Open #${next.build_number}`, href: links.build(next.id) },
      ]
    }
    return noRunner() ? [{ verb: 'Runners', href: links.runners() }] : undefined
  }
  const boxSays = () => {
    if (noRunner()) return 'No runner is online'
    return going() || !stopped() ? says().why : cause()?.means
  }
  const meta = () =>
    [
      versionText(build()),
      branchOf(build()),
      [shortSha(build()), build().commit_title].filter(Boolean).join(' '),
      says().took && !going() ? `Took ${says().took}` : undefined,
    ]
      .filter(Boolean)
      .join(' · ')
  const note = () => statusNote(build())
  const title = () => `Build #${build().build_number}`
  const endedAs = () => {
    const how = says().title
    return `${how[0].toLowerCase()}${how.slice(1)}`
  }

  return (
    <Page
      crumbs={[{ title: 'Builds', href: links.builds() }]}
      app={appOf(build())}
      title={title()}
      name={`#${build().build_number}`}
      progress={
        going() ? left()?.short : ended() ? statusWord(build()) : undefined
      }
      beside={beside()}
      why={[
        appOf(build()).name,
        build().context?.pipeline_name,
        build().workflow,
      ]
        .filter(Boolean)
        .join(' · ')}
      state={{
        is: note() ? listState(build()) : buildState(build().status),
        text: note() ?? statusWord(build()),
      }}
      meta={meta()}
      action={first() ?? again()}
      other={first() && again()}
      menu={menu()}
    >
      <Show when={build().status !== 'succeeded' || ended()}>
        <Callout
          is={says().state}
          title={says().title}
          code={cause()?.code}
          share={going() ? says().share : undefined}
          ending={ended() ? `${title()} ${endedAs()}` : undefined}
          acts={boxActs()}
        >
          <Said
            text={[boxSays(), cause()?.verdict].filter(Boolean).join('\n')}
          />
        </Callout>
      </Show>
      <Show when={asking() || explanation()}>
        <Why
          explanation={explanation()}
          mayAsk={mayExplain()}
          asking={asking()}
          onAsk={() => void explain()}
          lineHref={(quote) => {
            const at = quotedLine(logs(), quote)
            return at && logHref(at.step, at)
          }}
        />
      </Show>
      <Tabs label="Build" value={shown()} onChange={setTab} tabs={tabs()} />
      <testers.Sheet />
      <notes.Sheet />
      <ShareLink
        open={linking()}
        build={build()}
        files={files.isSuccess ? artifacts() : []}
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
