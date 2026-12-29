// One crash, ANR or caught error: how often it happens and to whom, what a device reported,
// and what an AI makes of it once somebody asks.
import type {
  CrashReach,
  CrashReport,
  Project,
  ReleaseStore,
} from '@oore/client/models'
import { getProjectOptions } from '@oore/client/solid-query'
import { useParams, useSearchParams } from '@solidjs/router'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, For, Show } from 'solid-js'
import { known } from '../data/answer'
import { scoped } from '../data/cache'
import { client } from '../data/client'
import {
  crashCause,
  crashDrawing,
  crashPlace,
  crashState,
  eventName,
  partsOf,
  signalsSay,
} from '../data/crash'
import { phoneName } from '../data/health'
import { webAddress } from '../data/leaving'
import { links } from '../data/links'
import { buildsIn } from '../data/permissions'
import { useCrash, useCrashExplanation, type CrashRef } from '../data/use-crash'
import { devicesText } from '../data/version-use'
import {
  Empty,
  Graph,
  Meter,
  Page,
  Section,
  When,
  type Act,
  type Fact,
  type Picked,
} from '../kit'
import { Why } from './build-why'
import { CrashReportPart } from './crash-report'
import { useFolded } from './reactive-hooks'
import { useActionRunner } from './screen-helpers'

const WORDS = {
  title: 'Why it crashes',
  read: 'the stack trace',
  failed: 'Could not explain this crash',
  quoted: 'In the stack trace',
}
/** The app caught it and went on. */
const CAUGHT_WORDS = {
  ...WORDS,
  title: 'Why it fails',
  failed: 'Could not explain this error',
}
const EVERY = 'all'
const FIRST = 5

/** Which versions, devices or systems it happens on, the most first. */
function Reach(props: { title: string; of: ReadonlyArray<CrashReach> }) {
  const { shown, rest } = useFolded(
    () => partsOf(props.of),
    (parts) => parts.slice(0, FIRST),
  )
  return (
    <Show when={props.of.length > 0}>
      <Section title={props.title} aside="7 days" rest={rest()}>
        <For each={shown()} keyed={(part) => part.name}>
          {(part) => (
            <Meter
              label={part().name}
              share={part().share}
              text=""
              end={part().text}
            />
          )}
        </For>
      </Section>
    </Show>
  )
}

function CrashPage(props: {
  of: CrashRef
  report: CrashReport
  project: Project
  /** May run builds in this app. */
  builds: boolean
}) {
  const [search, setSearch] = useSearchParams()
  const runner = useActionRunner()
  const told = useCrashExplanation(() => props.of)
  const issue = () => props.report.issue
  const cause = () => crashCause(issue())

  const explanation = () => known(told.found)
  const asking = () => told.explain.isPending
  const mayExplain = () => props.builds && told.offered()
  const explain = () =>
    void runner.run(() => told.explain.mutate(), {
      failed: 'Could not explain this',
    })
  const action = (): Act | undefined =>
    mayExplain() &&
    !asking() &&
    !told.found.isPending &&
    !explanation() &&
    props.report.stack_trace
      ? { verb: 'Explain with AI', onAct: explain }
      : undefined

  const version = () => String(search.version ?? EVERY)
  const events = () => props.report.events
  /** Which report is open: the newest, until somebody steps. */
  const at = createMemo(() =>
    Math.max(
      0,
      events().findIndex((event) => event.id === search.report),
    ),
  )
  const step = (by: number) => {
    const next = events()[at() + by]
    if (next) setSearch({ report: next.id }, { replace: true })
  }
  const picks = (): Array<Picked> => [
    ...(props.report.versions.length > 1 || version() !== EVERY
      ? [
          {
            label: 'Version',
            value: version(),
            options: [
              { id: EVERY, title: 'All versions' },
              ...[
                ...new Set([
                  ...(version() === EVERY ? [] : [version()]),
                  ...props.report.versions.map(({ name }) => name),
                ]),
              ].map((name) => ({ id: name, title: name })),
            ],
            onChange: (id: string) =>
              setSearch(
                { version: id === EVERY ? undefined : id, report: undefined },
                { replace: true },
              ),
          },
        ]
      : []),
  ]
  const facts = (): Array<Fact> => {
    const now = issue()
    const said = signalsSay(props.report.signals)
    const url = webAddress(now.url)
    return [
      { label: 'Platform', value: phoneName(props.of) },
      ...(now.events == null
        ? []
        : [
            {
              label: 'Reports, 7 days',
              value: now.events.toLocaleString('en'),
            },
          ]),
      ...(now.devices == null
        ? []
        : [{ label: 'Reached, 7 days', value: devicesText(now.devices) }]),
      ...(said ? [{ label: 'Signals', value: said }] : []),
      ...(now.first_version
        ? [{ label: 'First version', value: now.first_version }]
        : []),
      ...(now.last_version
        ? [{ label: 'Last version', value: now.last_version }]
        : []),
      ...(props.report.first_seen_at
        ? [
            {
              label: 'First seen',
              value: <When at={props.report.first_seen_at} />,
            },
          ]
        : []),
      ...(now.last_seen_at
        ? [{ label: 'Last seen', value: <When at={now.last_seen_at} /> }]
        : []),
      ...(url
        ? [
            {
              label: 'Firebase',
              value: (
                <a href={url} target="_blank" rel="noreferrer">
                  Crashlytics
                </a>
              ),
            },
          ]
        : []),
    ]
  }
  const drawing = createMemo(() => crashDrawing(props.report.days))
  return (
    <Page
      title={cause()}
      crumbs={[
        { title: 'Apps', href: links.apps() },
        { title: props.project.name, href: links.app(props.project.id) },
        { title: 'Health', href: links.appHealth(props.project.id) },
      ]}
      why={crashPlace(issue())}
      state={crashState(props.report)}
      facts={facts()}
      picks={picks()}
      action={action()}
      side={
        <>
          <Reach title="Versions" of={props.report.versions} />
          <Reach title="Devices" of={props.report.devices} />
          <Reach title="Systems" of={props.report.systems} />
        </>
      }
    >
      <Show when={asking() || explanation()}>
        <Why
          words={issue().kind === 'non_fatal' ? CAUGHT_WORDS : WORDS}
          explanation={explanation()}
          mayAsk={mayExplain()}
          asking={asking()}
          onAsk={explain}
        />
      </Show>
      <Show
        when={events()[at()]}
        fallback={<Empty title="No reports kept for this version" />}
      >
        {(event) => (
          <CrashReportPart
            of={props.of}
            eventId={event().id}
            name={eventName(event())}
            at={at()}
            count={events().length}
            onStep={step}
          />
        )}
      </Show>
      <Show when={drawing()}>
        {(drawn) => (
          <Section title="Last 7 days" aside="Crashlytics">
            <Graph {...drawn()} />
          </Section>
        )}
      </Show>
    </Page>
  )
}

function Loaded(props: { of: CrashRef }) {
  const [search] = useSearchParams()
  const crash = useCrash(
    () => props.of,
    () => (search.version ? String(search.version) : undefined),
  )
  const project = useQuery(() =>
    scoped(
      getProjectOptions({
        client: client(),
        path: { project_id: props.of.projectId },
      }),
    ),
  )
  const loaded = () => {
    const report = crash.data
    const detail = project.data
    return report && detail ? { report, detail } : undefined
  }
  return (
    <Show when={loaded()}>
      {(now) => (
        <CrashPage
          of={props.of}
          report={now().report}
          project={now().detail.project}
          builds={buildsIn(now().detail.current_user_role)}
        />
      )}
    </Show>
  )
}

const storeOf = (name: string | undefined): ReleaseStore =>
  name === 'app_store' ? 'app_store' : 'google_play'

export default function Crash() {
  const params = useParams()
  const of = (crashId: string): CrashRef => ({
    projectId: params.projectId ?? '',
    store: storeOf(params.store),
    crashId,
  })
  return (
    <Show when={params.crashId} keyed>
      {(crashId) => <Loaded of={of(crashId)} />}
    </Show>
  )
}
