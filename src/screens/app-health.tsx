// An app on people's phones: what each store measured against its limit,
// day by day, and the crashes and ANRs behind the numbers.
import type { StoreAppVitals } from '@oore/client/models'
import { createMemo, createSignal, For, Show } from 'solid-js'
import { useNavigate } from '@solidjs/router'
import { getProjectStoresOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { answer, known } from '../data/answer'
import { optional } from '../data/cache'
import { client } from '../data/client'
import {
  daysLine,
  issuesOf,
  limitLine,
  oldNumbers,
  phoneName,
  readings,
  storeName,
  unmeasured,
  versionLines,
  vitalsOf,
  type Issue,
  type Reading,
  type VersionLine,
} from '../data/health'
import { webAddress } from '../data/leaving'
import { links } from '../data/links'
import {
  isReading,
  problemOf,
  readLine,
  rowState,
  statusOf,
} from '../data/store-status'
import { nowSeconds } from '../data/time'
import { useCheckStores, useVitals } from '../data/use-vitals'
import {
  Button,
  Lines,
  Meter,
  Mono,
  Place,
  Row,
  Section,
  Sheet,
  Strip,
  Table,
  type Act,
} from '../kit'
import { useActionRunner } from './screen-helpers'
import { FirebaseHealth } from './app-firebase'
import { FixButton, useDetails } from './store-trouble'
import { AppVersions, useCounted } from './version-use'
import { joinMeta } from '../data/words'
import { NoStore, Unread } from './empty-states'
import { useFolded } from './reactive-hooks'

const FIRST = 10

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
          <Button quiet onClick={() => details.open(why())}>
            Details
          </Button>
          <details.Sheet />
        </Row>
      )}
    </Show>
  )
}

/**
 * "Was 0.52% · limit 1.09%", "Was 0.35% · 79% of limit 0.47%", "Over the 1.09%
 * limit since 1 Dec · was 1.02%", "2.4.0, was 700 ms in 2.3.0".
 */
function beside(reading: Reading): string | undefined {
  if (reading.limit) {
    const said = joinMeta(
      reading.overSince &&
        `over the ${reading.limit} limit ${reading.overSince}`,
      reading.was && `was ${reading.was}`,
      !reading.overSince &&
        (reading.over || !limitLine(reading)
          ? `limit ${reading.limit}`
          : `${limitLine(reading)} ${reading.limit}`),
    )
    return `${said.charAt(0).toUpperCase()}${said.slice(1)}`
  }
  const { version, before } = reading
  return before ? `${version}, was ${before.text} in ${before.at}` : version
}

function Rate(props: { line: VersionLine; rate: string | undefined }) {
  return (
    <Lines quiet={!props.line.typical || !props.rate}>
      {props.rate ?? 'Too few users'}
    </Lines>
  )
}

/** "Crashes 0.61% · ANRs 0.38%", for a phone. */
const ratesLine = ({ crashes, anrs }: VersionLine): string =>
  joinMeta(crashes && `Crashes ${crashes}`, anrs && `ANRs ${anrs}`)

/** Who has which version, and how that version does. Newest first. */
function Versions(props: { lines: ReadonlyArray<VersionLine> }) {
  return (
    <Table
      label="Versions"
      items={props.lines}
      id={(line) => String(line.code)}
      columns={[
        {
          title: 'Version',
          cell: (line) => (
            <Lines phone={{ under: [ratesLine(line)] }}>{line.title}</Lines>
          ),
        },
        {
          title: 'People',
          fit: true,
          keep: true,
          cell: (line) => line.people ?? 'Unknown',
        },
        {
          title: 'Crashes',
          fit: true,
          cell: (line) => <Rate line={line} rate={line.crashes} />,
        },
        {
          title: 'ANRs',
          fit: true,
          cell: (line) => <Rate line={line} rate={line.anrs} />,
        },
      ]}
    />
  )
}

function Store(props: {
  app: StoreAppVitals
  /** The app has two packages in this store. */
  several: boolean
  action?: Act
  onChange: (() => void) | undefined
}) {
  const measured = createMemo(() => readings(props.app))
  const title = (of = '') => {
    const said = `${phoneName(props.app)}${of}`
    return props.several ? `${said}, ${props.app.app_identifier}` : said
  }
  const span = () =>
    joinMeta(
      measured().length > 0 &&
        (props.app.store === 'app_store'
          ? 'By version'
          : daysLine([props.app])),
      !problemOf(props.app) && readLine(statusOf(props.app)),
    )
  const versions = createMemo(() => versionLines(props.app.versions))
  const counted = useCounted(
    () => props.app.project_id,
    () => props.app.store,
  )
  const [every, setEvery] = createSignal(false)
  const listed = () =>
    every() ? versions() : versions().filter((line) => line.leads)
  const rest = (): Act | undefined => {
    const more = versions().length - listed().length
    return more > 0
      ? {
          verb: more === 1 ? '1 older version' : `${more} older versions`,
          onAct: () => {
            setEvery(true)
          },
        }
      : undefined
  }
  return (
    <>
      <Section title={title()} aside={span()} action={props.action}>
        <Refused app={props.app} onChange={props.onChange} />
        <For
          each={measured()}
          keyed={(reading) => reading.kind}
          fallback={
            <Show when={!problemOf(props.app)}>
              <Row
                title={unmeasured(props.app)}
                meta={<Mono>{props.app.app_identifier}</Mono>}
              />
            </Show>
          }
        >
          {(reading) => (
            <Row
              title={reading().title}
              meta={beside(reading())}
              drawing={
                <Strip
                  label={reading().range}
                  marks={reading().marks}
                  limit={reading().limitAt}
                />
              }
              number={reading().text}
              over={reading().over}
            />
          )}
        </For>
      </Section>
      <Show when={counted()}>
        {(store) => (
          <AppVersions store={store()} rated={props.app.versions ?? []} />
        )}
      </Show>
      <Show when={versions().length > 0 && !counted()}>
        <Section title={title(' versions')} aside="7 days" rest={rest()}>
          <Versions lines={listed()} />
        </Section>
      </Show>
    </>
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
      title={shown()?.anr ? 'ANR' : 'Crash'}
      verb={shown()?.url ? 'Open in Play Console' : 'Close'}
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
                <Row title="Versions, last 28 days" end={{ text: range() }} />
              )}
            </Show>
            <Row
              title="App"
              meta={<Mono>{issue().app.app_identifier}</Mono>}
              end={{ text: issue().app.project_name }}
            />
          </>
        )}
      </Show>
    </Sheet>
  )
}

/** Crashes and ANRs, the ones most people meet first. */
export function Issues(props: { issues: Array<Issue>; apps?: boolean }) {
  const [opened, setOpened] = createSignal<Issue>()
  const { shown, rest } = useFolded(
    () => props.issues,
    (issues) => issues.slice(0, FIRST),
  )
  return (
    <Show when={props.issues.length > 0}>
      <Section
        title="Crashes and ANRs"
        count={props.issues.length}
        rest={rest()}
      >
        <For each={shown()} keyed={(issue) => issue.key}>
          {(issue) => (
            <Row
              app={
                props.apps
                  ? {
                      id: issue().app.project_id,
                      name: issue().app.project_name,
                    }
                  : undefined
              }
              title={issue().anr ? `ANR: ${issue().cause}` : issue().cause}
              meta={
                <Place
                  of={
                    joinMeta(
                      props.apps ? issue().app.project_name : undefined,
                      issue().versions,
                    ) || undefined
                  }
                  at={issue().location}
                />
              }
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
  const apps = createMemo(() =>
    vitalsOf(answer(vitals)?.apps ?? [], props.projectId),
  )
  const failed = createMemo(() => vitals.data === null)
  const several = (store: StoreAppVitals['store']) =>
    vitalsOf(apps(), props.projectId, store).length > 1
  const check = useStoreCheck(() => props.projectId)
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
      <For
        each={apps()}
        keyed={(app) => `${app.store} ${app.app_identifier}`}
        fallback={
          <Unmeasured projectId={props.projectId} connects={props.connects} />
        }
      >
        {(app, index) => (
          <Store
            app={app()}
            several={several(app().store)}
            action={index() === 0 ? check() : undefined}
            onChange={props.connects ? change : undefined}
          />
        )}
      </For>
      <Issues issues={issuesOf(apps(), nowSeconds())} />
      <FirebaseHealth
        projectId={props.projectId}
        connects={props.connects}
        onChange={change}
      />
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
