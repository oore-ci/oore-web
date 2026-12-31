// An app on people's phones: the numbers of both stores over one graph, the
// versions people have in one table, and the crashes and ANRs behind them.
import type {
  Release,
  ReleaseStore,
  StoreAppVitals,
  StoreVersionUse,
} from '@oore/client/models'
import type { JSX } from '@solidjs/web'
import { createMemo, createSignal, For, Show } from 'solid-js'
import { useNavigate, useSearchParams } from '@solidjs/router'
import {
  getProjectStoresOptions,
  listReleasesOptions,
} from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { answer, known } from '../data/answer'
import {
  channelsDrawing,
  crashFreeDrawing,
  healthFigures,
  versionRows,
  versionsDrawing,
  versionsIn,
  vitalDrawing,
  type VersionRow,
} from '../data/app-health'
import { optional, scoped } from '../data/cache'
import { kindName } from '../data/error-kinds'
import { useErrorKinds } from '../data/use-error-kinds'
import { latestVersions, type Latest } from '../data/release-channels'
import { client } from '../data/client'
import {
  crashlyticsIssues,
  issuesOf,
  oldNumbers,
  phoneName,
  readings,
  storeName,
  unmeasured,
  vitalsOf,
  type Issue,
} from '../data/health'
import { webAddress } from '../data/leaving'
import { installsLine, installsOf, spreadOf } from '../data/store-installs'
import { links } from '../data/links'
import {
  isReading,
  problemOf,
  readLine,
  rowState,
  statusOf,
} from '../data/store-status'
import { nowSeconds } from '../data/time'
import { readLine as countedLine } from '../data/version-use'
import { useCheckStores, useVitals } from '../data/use-vitals'
import {
  Button,
  Figures,
  Filters,
  Graph,
  Icon,
  Lines,
  Meter,
  Mono,
  Place,
  Row,
  Section,
  Sheet,
  Table,
  Views,
  type Act,
  type Column,
} from '../kit'
import { useActionRunner } from './screen-helpers'
import { FixButton, InstallsTrouble, useDetails } from './store-trouble'
import { useCounted } from './version-use'
import { joinMeta } from '../data/words'
import { NoStore, Unread } from './empty-states'
import { useFolded, useTabParam } from './reactive-hooks'

const FIRST = 10
/** As many releases as the server lists at once, newest first. */
const MOST = 200

/**
 * "Check now", for the stores of one app or of all of them. It goes on until
 * the app's reads are over; of all apps, one is always being read.
 */
export function useStoreCheck(projectId: () => string | undefined) {
  const runner = useActionRunner()
  const check = useCheckStores()
  const vitals = useVitals()
  const reading = createMemo(() => {
    const id = projectId()
    if (id === undefined) return false
    const all = known(vitals)
    return [...(all?.apps ?? []), ...(all?.firebase ?? [])].some(
      (app) => app.project_id === id && isReading(app),
    )
  })
  return (): Act => ({
    verb: 'Check now',
    icon: 'again',
    bare: true,
    plain: true,
    pending: check.isPending || reading(),
    onAct: () =>
      void runner.run(() => check.mutate(projectId()), {
        done: projectId() === undefined ? 'Reading the stores' : undefined,
        failed: 'Could not read the stores',
      }),
  })
}

/** "Not readable" with the reason, the button that helps and the rest. */
function Refused(props: {
  app: StoreAppVitals
  onChange: (() => void) | undefined
}) {
  const details = useDetails(() => phoneName(props.app))
  const problem = createMemo(() => problemOf(props.app))
  return (
    <Show when={problem()}>
      {(why) => (
        <Row
          wrap
          title={why().message}
          meta={oldNumbers(props.app)}
          badge={{ is: 'bad', text: 'Not readable' }}
        >
          <FixButton problem={why()} onChange={props.onChange} />
          <Button quiet label="Details" onClick={() => details.open(why())}>
            <Icon name="info" />
          </Button>
          <details.Sheet />
        </Row>
      )}
    </Show>
  )
}

type Phones = 'all' | ReleaseStore

const PHONES = ['all', 'google_play', 'app_store'] as const
const PHONE_CHOICES = [
  { id: 'all', title: 'All' },
  { id: 'google_play', title: phoneName({ store: 'google_play' }) },
  { id: 'app_store', title: phoneName({ store: 'app_store' }) },
]

/** The numbers of every store, and the one that is picked over time. */
function Trends(props: {
  apps: ReadonlyArray<StoreAppVitals>
  counted: ReadonlyArray<StoreVersionUse>
  /** The versions of every store, whose colours hold for each of them. */
  every: ReadonlyArray<StoreVersionUse>
  /** The newest version on each channel of every store. */
  latest: ReadonlyArray<Latest>
  phones: Phones
  /** The choice of platform, where there is one. */
  views: JSX.Element
  onChange: (() => void) | undefined
}) {
  const [search, setSearch] = useSearchParams()
  const spread = createMemo(() => spreadOf(props.counted, props.apps))
  const figures = createMemo(() =>
    healthFigures(props.apps, spread(), props.latest),
  )
  /** The one asked for, else what is over its limit, else the first. */
  const picked = createMemo(
    () =>
      figures().find((figure) => figure.id === search.show) ??
      figures().find((figure) => figure.over) ??
      figures()[0],
  )
  const drawing = createMemo(() => {
    const id = picked()?.id
    if (id === undefined) return undefined
    if (id === 'crash_free') return crashFreeDrawing(props.counted)
    if (id !== 'versions') return vitalDrawing(props.apps, id)
    return (
      channelsDrawing(spread(), props.latest) ??
      versionsIn(
        versionsDrawing(props.every),
        props.every,
        props.phones === 'all' ? undefined : props.phones,
      )
    )
  })
  /** When the numbers that are drawn were read. */
  const aside = () => {
    const id = picked()?.id
    if (id === 'versions' || id === 'crash_free') {
      const installs = props.apps.flatMap((app) => installsOf(app) ?? [])[0]
      const counted = props.counted[0]
      // Crashlytics that counted nothing leaves the graph to the reports.
      return counted && (counted.versions.length > 0 || !installs)
        ? countedLine(counted)
        : installs && installsLine(installs)
    }
    const from = props.apps.find((app) =>
      app.vitals.some((vital) => vital.kind === id),
    )
    return from && !problemOf(from) ? readLine(statusOf(from)) : undefined
  }
  const refused = () => props.apps.filter((app) => problemOf(app))
  const silent = () =>
    props.apps.filter((app) => !problemOf(app) && readings(app).length === 0)
  return (
    <Section title="Trends" aside={aside()} views={props.views}>
      <For
        each={refused()}
        keyed={(app) => `${app.store} ${app.app_identifier}`}
      >
        {(app) => <Refused app={app()} onChange={props.onChange} />}
      </For>
      <InstallsTrouble apps={props.apps} onChange={props.onChange} />
      <Show when={figures().length > 0}>
        <Figures
          label="What is drawn"
          of={figures()}
          value={picked()?.id ?? ''}
          onChange={(show) => setSearch({ show }, { replace: true })}
        />
      </Show>
      <Show when={drawing()}>{(drawn) => <Graph {...drawn()} />}</Show>
      <For
        each={silent()}
        keyed={(app) => `${app.store} ${app.app_identifier}`}
      >
        {(app) => (
          <Row
            title={`${phoneName(app())}: ${unmeasured(app()).toLowerCase()}`}
            meta={<Mono>{app().app_identifier}</Mono>}
          />
        )}
      </For>
    </Section>
  )
}

/** Who has which version on which phones, and how it does. Newest first. */
function Versions(props: { rows: ReadonlyArray<VersionRow> }) {
  const { shown, rest } = useFolded(
    () => props.rows,
    (rows) => rows.filter((row) => !row.rare),
    (left) => (left === 1 ? '1 older version' : `${left} older versions`),
  )
  const has = (of: (row: VersionRow) => string | undefined) =>
    props.rows.some((row) => of(row) !== undefined)
  const both = () => new Set(props.rows.map((row) => row.phone)).size > 1
  const number = (
    title: string,
    of: (row: VersionRow) => string | undefined,
    more?: { keep?: boolean; none?: string },
  ): Array<Column<VersionRow>> =>
    has(of)
      ? [
          {
            title,
            fit: true,
            keep: more?.keep,
            cell: (row) => (
              <Lines quiet={of(row) === undefined}>
                {of(row) ?? more?.none ?? '–'}
              </Lines>
            ),
          },
        ]
      : []
  return (
    <Show when={props.rows.length > 0}>
      <Section title="Versions" aside="7 days" rest={rest()}>
        <Table
          label="Versions"
          items={shown()}
          id={(row) => row.id}
          columns={[
            {
              title: 'Version',
              cell: (row) => (
                <Lines phone={{ under: [both() && row.phone, row.channel] }}>
                  {row.title}
                </Lines>
              ),
            },
            ...(both()
              ? [{ title: 'Platform', cell: (row: VersionRow) => row.phone }]
              : []),
            ...(has((row) => row.channel)
              ? [
                  {
                    title: 'Channel',
                    cell: (row: VersionRow) => row.channel ?? '–',
                  },
                ]
              : []),
            ...number('Rollout', (row) => row.rollout),
            ...number('Share', (row) => row.share, { keep: true }),
            ...number('Devices', (row) => row.devices),
            ...number('Installed', (row) => row.installed),
            ...number('Crash-free', (row) => row.crashFree, {
              keep: true,
              none: 'Too few users',
            }),
            ...number('ANRs', (row) => row.anrs),
          ]}
        />
      </Section>
    </Show>
  )
}

/** All a store says about one crash, and the way to its stack trace. */
function IssueSheet(props: { issue: Issue | undefined; onClose: () => void }) {
  // The words stay while the sheet slides away.
  const shown = createMemo<Issue | undefined>((last) => props.issue ?? last)
  const open = () => {
    const url = webAddress(shown()?.url)
    if (url) window.open(url, '_blank', 'noopener')
    props.onClose()
  }
  return (
    <Sheet
      open={props.issue !== undefined}
      title={kindName(shown()?.kind ?? 'crash')}
      verb={shown()?.url ? `Open in ${shown()?.at}` : 'Close'}
      reads={!shown()?.url}
      leave="Close"
      onClose={() => props.onClose()}
      onDone={open}
    >
      <Show when={shown()}>
        {(issue) => (
          <>
            <Row
              wrap
              title={issue().whole}
              meta={<Mono>{issue().location}</Mono>}
            />
            <Row title="Reached" end={{ text: issue().people }} />
            <Row title="Reported" end={{ text: issue().reports }} />
            <Row title="Last seen" end={{ text: issue().last ?? 'Unknown' }} />
            <Show when={issue().versions}>
              {(range) => (
                <Row
                  title={issue().app ? 'Versions, last 28 days' : 'Versions'}
                  end={{ text: range() }}
                />
              )}
            </Show>
            <Row title="Platform" end={{ text: issue().phone }} />
            <Show when={issue().app}>
              {(app) => (
                <Row
                  title="App"
                  meta={<Mono>{app().app_identifier}</Mono>}
                  end={{ text: app().project_name }}
                />
              )}
            </Show>
          </>
        )}
      </Show>
    </Sheet>
  )
}

/** What goes wrong in the apps, the ones most people meet first. */
export function Issues(props: {
  /** "Crashes and ANRs" where nothing else is told apart. */
  title?: string
  issues: Array<Issue>
  apps?: boolean
  aside?: string
  /** The choices of who reports them and of what kind they are. */
  views?: JSX.Element
}) {
  const [opened, setOpened] = createSignal<Issue>()
  const { shown, rest } = useFolded(
    () => props.issues,
    (issues) => issues.slice(0, FIRST),
  )
  return (
    <Show when={props.issues.length > 0}>
      <Section
        title={props.title ?? 'Crashes and ANRs'}
        count={props.issues.length}
        aside={props.aside}
        views={props.views}
        rest={rest()}
      >
        <For each={shown()} keyed={(issue) => issue.key}>
          {(issue) => (
            <Row
              app={
                props.apps && issue().app
                  ? {
                      id: issue().app?.project_id ?? '',
                      name: issue().app?.project_name ?? '',
                    }
                  : undefined
              }
              title={
                issue().kind === 'crash'
                  ? issue().cause
                  : `${kindName(issue().kind)}: ${issue().cause}`
              }
              meta={
                <Place
                  of={
                    joinMeta(
                      props.apps ? issue().app?.project_name : issue().phone,
                      issue().versions,
                    ) || undefined
                  }
                  at={issue().location}
                />
              }
              href={issue().href}
              press={{
                verb: 'Details',
                onAct: () => setOpened(issue()),
              }}
              end={{ text: `${issue().people}, ${issue().reports}` }}
              when={issue().last}
            />
          )}
        </For>
      </Section>
      <IssueSheet issue={opened()} onClose={() => setOpened(undefined)} />
    </Show>
  )
}

const SOURCES = ['firebase', 'stores'] as const
const SOURCE_CHOICES = [
  { id: 'firebase', title: 'Crashlytics' },
  { id: 'stores', title: 'Google Play' },
]

/** Crashlytics sees both platforms and says more, so it is asked first. */
function Crashes(props: {
  projectId: string
  apps: ReadonlyArray<StoreAppVitals>
  counted: ReadonlyArray<StoreVersionUse>
}) {
  const [source, setSource] = useTabParam(SOURCES, 'firebase', 'source')
  const firebase = createMemo(() =>
    crashlyticsIssues(props.projectId, props.counted, nowSeconds()),
  )
  const stores = createMemo(() => issuesOf(props.apps, nowSeconds()))
  const both = () => firebase().length > 0 && stores().length > 0
  const counts = () =>
    both() ? source() === 'firebase' : firebase().length > 0
  const kinds = useErrorKinds(
    () => props.projectId,
    () => (counts() ? firebase() : stores()),
  )
  const caught = () => kinds.choices().some(({ id }) => id === 'non_fatal')
  return (
    <Issues
      title={caught() ? 'Errors' : undefined}
      issues={kinds.shown()}
      aside={counts() ? (both() ? '7 days' : 'Crashlytics, 7 days') : undefined}
      views={
        <>
          <Show when={kinds.choices().length > 1}>
            <Filters
              label="Kinds of errors"
              values={kinds.values()}
              onFlip={kinds.flip}
              options={kinds.choices()}
            />
          </Show>
          <Show when={both()}>
            <Views
              label="Reported by"
              value={source()}
              onChange={setSource}
              options={SOURCE_CHOICES}
            />
          </Show>
        </>
      }
    />
  )
}

/** The newest version of each channel, once the releases are there. */
function useLatest(projectId: () => string) {
  const listed = useQuery(() =>
    scoped(
      listReleasesOptions({
        client: client(),
        query: { project_id: projectId(), limit: MOST },
      }),
    ),
  )
  return createMemo(() => {
    const all: ReadonlyArray<Release> = answer(listed)?.releases ?? []
    return latestVersions(all)
  })
}

/**
 * An app with no numbers yet: connected and being read, or without the app's
 * name in a store, or not connected at all. Only the last has no store.
 */
function Unmeasured(props: { projectId: string; connects: boolean }) {
  const asked = useQuery(() =>
    optional(
      getProjectStoresOptions({
        client: client(),
        path: { project_id: props.projectId },
      }),
    ),
  )
  const stores = createMemo(() => {
    const now = answer(asked)
    return [
      { title: 'App Store', store: now?.app_store },
      { title: 'Google Play', store: now?.google_play },
    ].flatMap(({ title, store }) =>
      store ? [{ title, status: statusOf(store) }] : [],
    )
  })
  return (
    <Show
      when={stores().length > 0}
      fallback={
        <NoStore projectId={props.connects ? props.projectId : undefined} />
      }
    >
      <Section title="Stores">
        <For each={stores()} keyed={(each) => each.title}>
          {(each) => (
            <Row
              state={rowState(each().status)}
              title={each().title}
              meta={each().status.problem?.message ?? readLine(each().status)}
              href={
                props.connects ? links.appStores(props.projectId) : undefined
              }
            />
          )}
        </For>
      </Section>
    </Show>
  )
}

export function AppHealth(props: {
  projectId: string
  /** May connect the app to a store. */
  connects: boolean
}) {
  const navigate = useNavigate()
  const vitals = useVitals()
  const [phones, setPhones] = useTabParam(PHONES, 'all', 'platform')
  const apps = createMemo(() =>
    vitalsOf(answer(vitals)?.apps ?? [], props.projectId),
  )
  const every = useCounted(() => props.projectId)
  const latest = useLatest(() => props.projectId)
  const failed = createMemo(() => vitals.data === null)
  /** An app in one store has nothing to choose between. */
  const both = () =>
    new Set([...apps(), ...every()].map(({ store }) => store)).size > 1
  const picked = () => (both() ? phones() : 'all')
  const here = <Of extends { store: ReleaseStore }>(all: ReadonlyArray<Of>) =>
    picked() === 'all' ? all : all.filter(({ store }) => store === picked())
  const shown = createMemo(() => here(apps()))
  const counted = createMemo(() => here(every()))
  const change = () => navigate(links.appStores(props.projectId))
  return (
    <Show
      when={!failed()}
      fallback={
        <Unread
          title="Store health did not load"
          onRetry={() => void vitals.refetch()}
        />
      }
    >
      <Show
        when={apps().length + every().length > 0}
        fallback={
          <Show when={!props.connects}>
            <Unmeasured projectId={props.projectId} connects={false} />
          </Show>
        }
      >
        <Trends
          apps={shown()}
          counted={counted()}
          every={spreadOf(every(), apps())}
          latest={latest()}
          phones={picked()}
          onChange={props.connects ? change : undefined}
          views={
            <Show when={both()}>
              <Views
                label="Platform"
                value={phones()}
                onChange={setPhones}
                options={PHONE_CHOICES}
              />
            </Show>
          }
        />
        <Versions rows={versionRows(shown(), counted(), latest())} />
      </Show>
      <Crashes projectId={props.projectId} apps={shown()} counted={counted()} />
    </Show>
  )
}

/** The same numbers small, for the column beside an app or a release. */
export function HealthBeside(props: {
  projectId: string
  store?: StoreAppVitals['store']
}) {
  const vitals = useVitals()
  // The page does not wait for what stands beside it.
  const apps = createMemo(() =>
    vitalsOf(
      vitals.isSuccess ? (answer(vitals)?.apps ?? []) : [],
      props.projectId,
      props.store,
    ).filter((app) => app.vitals.length > 0),
  )
  return (
    <Show when={apps().length > 0}>
      <Section
        title="Health"
        all={{ title: 'Open', href: links.appHealth(props.projectId) }}
      >
        <For
          each={apps()}
          keyed={(app) => `${app.store} ${app.app_identifier}`}
        >
          {(app) => (
            <>
              <Show when={problemOf(app())}>
                <Row
                  title={storeName(app())}
                  meta={oldNumbers(app())}
                  badge={{ is: 'bad', text: 'Not readable' }}
                />
              </Show>
              <For each={readings(app())} keyed={(reading) => reading.kind}>
                {(reading) => (
                  <Show
                    when={reading().limit}
                    fallback={
                      <Row
                        title={reading().title}
                        end={{ text: reading().text }}
                      />
                    }
                  >
                    {(limit) => (
                      <Meter
                        label={reading().title}
                        share={reading().share}
                        text={reading().text}
                        limit={reading().limitAt}
                        end={`limit ${limit()}`}
                        bad={reading().over}
                      />
                    )}
                  </Show>
                )}
              </For>
            </>
          )}
        </For>
      </Section>
    </Show>
  )
}
