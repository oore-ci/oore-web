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
import { createMemo, createSignal, For, lazy, Loading, Show } from 'solid-js'
import { useBuildActions } from '../data/build-actions'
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
import { stands } from '../data/board'
import {
  appOf,
  buildState,
  filesStay,
  isGoing,
  listState,
  ranOver,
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
import { nowSeconds, thisSecond } from '../data/time'
import { answer } from '../data/answer'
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
  type MenuItem,
  type Tab,
} from '../kit'
import { Analysis } from './build-analysis'
import { TesterNotes, useNoteSheet } from './build-notes'
import { Apps, facts, Files, SentTo, Tests } from './build-parts'
import { ShareLink, useTesters } from './build-share'
import { FailedTests, Why } from './build-why'
import { DetailRoute } from './detail-route'
import { InStores } from './in-stores'
import { Findings } from './readiness'
import { ReleaseNotes } from './release-notes'
import { ReleaseStage } from './release-stage'
import { RunsSection } from './runs-section'
import {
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

  /** The file made for the phone the page is open on. */
  const mine = () =>
    installFor(answer(files)?.artifacts ?? [], thisDevice(), nowSeconds())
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
    // A rehearsal's uploads are offered as its release, not as a retry.
    const retryable =
      writes() && !build().rehearsal ? (props.detail.retryable_steps ?? []) : []
    return [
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
    words.set('tab', 'logs')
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

  const artifacts = () => answer(files)?.artifacts ?? []
  const changed = (id: string) => sizeChange(quality.sizes(), id)
  const sent = () =>
    releases().filter((release) => release.build_id === buildId())
  const results = () => answer(tests, !going()) ?? undefined
  const found = () => quality.analysis()?.analysis?.counts
  const [tab, setTab] = useTabParam(TABS, linked() ? 'logs' : 'summary')

  const Summary = () => (
    <Columns
      side={
        <>
          <Values
            title="Details"
            facts={facts(
              build(),
              build().status === 'succeeded'
                ? filesStay(props.detail.retention, nowSeconds())
                : undefined,
              source(),
            )}
          />
          <testers.Beside />
          <RunsSection
            runs={[build(), ...neighbours.earlier()]}
            most={AROUND}
          />
        </>
      }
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
      <TesterNotes buildId={buildId()} action={notes.act()} />
      <Apps files={artifacts()} changed={changed} />
      <SentTo releases={sent()} />
      <Findings title="Release rehearsal" items={rehearsed()} />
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
      <Show when={!hasLog() && steps().length === 0 && !log.failed()}>
        <Empty title={going() ? 'No log yet' : 'No log was kept'} />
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
                  {(all) => <FailedTests results={all()} />}
                </Show>
              </>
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
  const openLog = (step?: string) => {
    if (step) setPicked(step)
    setTab('logs')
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

  return (
    <Page
      crumbs={[{ title: 'Builds', href: links.builds() }]}
      title={`Build #${build().build_number}`}
      progress={going() ? left()?.short : undefined}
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
      <Show when={stopped() || waitsForApproval() || going()}>
        <Callout
          is={says().state}
          title={says().title}
          code={stopped() ? why() : undefined}
          acts={
            stopped()
              ? [
                  { verb: 'Open the log', onAct: () => openLog() },
                  ...(mayExplain() && !explanation()
                    ? [
                        {
                          verb: 'Explain with AI',
                          pending: told.explain.isPending,
                          onAct: () => void explain(),
                        },
                      ]
                    : []),
                ]
              : undefined
          }
        >
          {stopped() ? undefined : says().why}
        </Callout>
      </Show>
      <Tabs label="Build" value={tab()} onChange={setTab} tabs={tabs()} />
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
