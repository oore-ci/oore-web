// An app on people's phones: what each store measured against its limit,
// day by day, and the crashes and ANRs behind the numbers.
import type { StoreAppVitals } from '@oore/client/models'
import { createMemo, createSignal, For, Show } from 'solid-js'
import { answer } from '../data/answer'
import {
  issuesOf,
  limitLine,
  oldNumbers,
  phoneName,
  readings,
  storeName,
  unmeasured,
  vitalsOf,
  type Issue,
  type Reading,
} from '../data/health'
import { links } from '../data/links'
import { ago, nowSeconds } from '../data/time'
import { useCheckStores, useVitals } from '../data/use-vitals'
import {
  Empty,
  Meter,
  Mono,
  Row,
  Section,
  Sheet,
  Strip,
  type Act,
} from '../kit'
import { useActionRunner } from './screen-helpers'

const FIRST = 10

/** "Check now", for the stores of one app or of all of them. */
export function useStoreCheck(projectId: () => string | undefined) {
  const runner = useActionRunner()
  const check = useCheckStores()
  return (): Act => ({
    verb: 'Check now',
    pending: check.isPending,
    onAct: () =>
      void runner.run(() => check.mutate(projectId()), {
        describe: (said) => said,
        failed: 'Could not read the stores',
      }),
  })
}

/** Nobody knows how the apps do: the answer did not come. */
export function Unread(props: { onRetry: () => void }) {
  return (
    <Empty
      title="Store health did not load"
      action={{ verb: 'Try again', onAct: () => props.onRetry() }}
    />
  )
}

/** "Limit 1.09%", "79% of limit 0.47%", "2.4.0, was 700 ms in 2.3.0". */
function beside(reading: Reading): string | undefined {
  if (reading.limit) {
    return reading.over || !limitLine(reading)
      ? `Limit ${reading.limit}`
      : `${limitLine(reading)} ${reading.limit}`
  }
  const { version, before } = reading
  return before ? `${version}, was ${before.text} in ${before.at}` : version
}

function Store(props: {
  app: StoreAppVitals
  /** The app has two packages in this store. */
  several: boolean
  action?: Act
}) {
  const measured = createMemo(() => readings(props.app))
  const title = () => {
    const phone = phoneName(props.app)
    return props.several ? `${phone}, ${props.app.app_identifier}` : phone
  }
  const span = () => {
    const at = props.app.refreshed_at
    return [
      measured().length > 0 &&
        (props.app.store === 'app_store' ? 'By version' : '28 days'),
      at && !props.app.error && `Read ${ago(nowSeconds() - at)}`,
    ]
      .filter(Boolean)
      .join(' · ')
  }
  return (
    <Section title={title()} aside={span()} action={props.action}>
      <Show when={props.app.error}>
        {(why) => (
          <Row
            wrap
            title={why()}
            meta={oldNumbers(props.app, nowSeconds())}
            badge={{ is: 'bad', text: 'Not readable' }}
          />
        )}
      </Show>
      <For
        each={measured()}
        keyed={(reading) => reading.kind}
        fallback={
          <Show when={!props.app.error}>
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
  )
}

/** All a store says about one crash, and the way to its stack trace. */
function IssueSheet(props: { issue: Issue | undefined; onClose: () => void }) {
  // The words stay while the sheet slides away.
  const shown = createMemo<Issue | undefined>((last) => props.issue ?? last)
  const open = () => {
    const url = shown()?.url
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
  const [every, setEvery] = createSignal(false)
  const [opened, setOpened] = createSignal<Issue>()
  const shown = () => (every() ? props.issues : props.issues.slice(0, FIRST))
  const rest = (): Act | undefined =>
    props.issues.length > shown().length
      ? {
          verb: `${props.issues.length - shown().length} more`,
          onAct: () => {
            setEvery(true)
          },
        }
      : undefined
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
                <>
                  <Show when={props.apps}>{issue().app.project_name} · </Show>
                  <Mono>{issue().location}</Mono>
                </>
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

export function AppHealth(props: {
  projectId: string
  /** May connect the app to a store. */
  connects: boolean
}) {
  const vitals = useVitals()
  const apps = createMemo(() =>
    vitalsOf(answer(vitals)?.apps ?? [], props.projectId),
  )
  const failed = createMemo(() => vitals.data === null)
  const several = (store: StoreAppVitals['store']) =>
    vitalsOf(apps(), props.projectId, store).length > 1
  const check = useStoreCheck(() => props.projectId)
  return (
    <Show
      when={!failed()}
      fallback={<Unread onRetry={() => void vitals.refetch()} />}
    >
      <Show
        when={apps().length > 0}
        fallback={
          <Empty
            title="No store is connected"
            action={
              props.connects
                ? {
                    verb: 'Connect a store',
                    href: links.appStores(props.projectId),
                  }
                : undefined
            }
          />
        }
      >
        <For
          each={apps()}
          keyed={(app) => `${app.store} ${app.app_identifier}`}
        >
          {(app, index) => (
            <Store
              app={app()}
              several={several(app().store)}
              action={index() === 0 ? check() : undefined}
            />
          )}
        </For>
        <Issues issues={issuesOf(apps(), nowSeconds())} />
      </Show>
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
              <Show when={app().error}>
                <Row
                  title={storeName(app())}
                  meta={oldNumbers(app(), nowSeconds())}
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
