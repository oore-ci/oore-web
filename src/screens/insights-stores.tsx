// How every app does on both stores, in one table: what is over a limit or
// not readable first, each measure on one scale, and what crashes under it.
import type { StoreAppVitals } from '@oore/client/models'
import { listProjectsOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, For, Show, untrack } from 'solid-js'
import { answer } from '../data/answer'
import { optional } from '../data/cache'
import { client } from '../data/client'
import { daysLine, issuesOf } from '../data/health'
import { links } from '../data/links'
import { can } from '../data/permissions'
import { session } from '../data/session'
import {
  byMeasure,
  cellOf,
  MANY,
  measuresIn,
  NOTHING_SHOWN,
  phoneLines,
  type PhoneLine,
  rowsShown,
  SHOW_CHOICES,
  SHOWS,
  storeRows,
  type Measure,
  type StoreRow,
} from '../data/store-table'
import { nowSeconds } from '../data/time'
import { asOne } from '../data/as-one'
import { useVitals } from '../data/use-vitals'
import {
  Bad,
  Badge,
  Empty,
  Lines,
  Section,
  Strip,
  Table,
  Views,
  type Column,
} from '../kit'
import { Issues, useStoreCheck } from './app-health'
import { Unread } from './empty-states'
import { useTabParam } from './screen-helpers'

function Cell(props: {
  row: StoreRow
  measure: Measure
  shown: ReadonlyArray<Measure>
}) {
  const cell = createMemo(() => cellOf(props.row, props.measure, props.shown))
  const number = () => {
    const now = cell()
    return now.is === 'number' ? now : undefined
  }
  const refusal = () => {
    const now = cell()
    return now.is === 'refused' ? now : undefined
  }
  const said = () => {
    const now = cell()
    return now.is === 'words' ? now.text : undefined
  }
  return (
    <>
      <Show when={number()}>
        {(told) => (
          <Lines
            sub={told().sub}
            drawing={
              <Show when={told().drawn}>
                {(limit) => (
                  <Strip
                    label={told().reading.range}
                    marks={told().reading.marks}
                    limit={limit()}
                  />
                )}
              </Show>
            }
          >
            <Show when={told().reading.over} fallback={told().reading.text}>
              <Bad>{told().reading.text}</Bad>
            </Show>
            {'\u00a0 '}
            <Show when={told().refused}>
              <Badge is="bad" text="Not readable" />
            </Show>
          </Lines>
        )}
      </Show>
      <Show when={refusal()}>
        {(told) => (
          <Lines across={told().across} sub={told().why}>
            <Badge is="bad" text="Not readable" />
          </Lines>
        )}
      </Show>
      <Show when={said()}>{(words) => <Lines quiet>{words()}</Lines>}</Show>
    </>
  )
}

/** "Crashes 1.22% · ANRs 0.20%", red where it is over. */
const onPhone = (line: PhoneLine) => (
  <For each={line} keyed={false}>
    {(part, index) => (
      <>
        {index > 0 ? ' · ' : ''}
        <Show when={part().bad} fallback={part().text}>
          <Bad>{part().text}</Bad>
        </Show>
      </>
    )}
  </For>
)

/** One app has one place to connect a store at; many have none in common. */
function NoStoreYet() {
  const asked = useQuery(() =>
    optional(listProjectsOptions({ client: client(), query: { limit: 2 } })),
  )
  const only = createMemo(() => {
    const apps = answer(asked)?.projects ?? []
    return apps.length === 1 && can(session().role, 'projects:write')
      ? apps[0]
      : undefined
  })
  return (
    <Empty
      title="No store numbers yet"
      action={
        only() && {
          verb: 'Open its stores',
          href: links.appStores(only()?.id ?? ''),
        }
      }
    />
  )
}

function Stores(props: { apps: ReadonlyArray<StoreAppVitals> }) {
  const check = useStoreCheck(() => undefined)
  const [show, setShow] = useTabParam(SHOWS, 'all', 'show')
  const rows = createMemo(() => {
    const { apps } = props
    return untrack(() => storeRows(apps))
  })
  const shown = createMemo(() => rowsShown(rows(), show()))
  /** What crashes in the apps that are shown. */
  const issues = createMemo(() => {
    const here = new Set(shown().map((row) => row.projectId))
    return issuesOf(
      props.apps.filter((app) => here.has(app.project_id)),
      nowSeconds(),
    )
  })
  const measures = createMemo(() => measuresIn(rows()))
  const columns = createMemo(
    (): [Column<StoreRow>, ...Array<Column<StoreRow>>] => [
      {
        title: 'App',
        grow: 1.2,
        sort: (a, b) => a.name.localeCompare(b.name),
        cell: (row) => (
          <Lines
            sub={row.packages}
            phone={{
              under: [row.packages, ...phoneLines(row).map(onPhone)],
            }}
          >
            {row.name}
          </Lines>
        ),
      },
      ...measures().map((measure): Column<StoreRow> => ({
        title: measure.title,
        grow: measure.side === 'play' ? 1.3 : 0.75,
        sort: byMeasure(measure),
        cell: (row) => <Cell row={row} measure={measure} shown={measures()} />,
      })),
    ],
  )
  return (
    <>
      <Section
        title="Stores"
        aside={
          rows().some((row) => row.play) ? daysLine(props.apps) : undefined
        }
        action={check()}
        bare
      >
        <Table
          label="Stores"
          columns={columns()}
          whole
          items={shown()}
          id={(row) => row.id}
          app={(row) => ({ id: row.projectId, name: row.name })}
          href={(row) => links.appHealth(row.projectId)}
          find={
            rows().length > MANY
              ? {
                  label: 'Search apps',
                  text: (row) => `${row.name} ${row.packages ?? ''}`,
                }
              : undefined
          }
          tools={
            <Show when={rows().length > MANY || show() !== 'all'}>
              <Views
                label="Which apps"
                value={show()}
                onChange={setShow}
                options={SHOW_CHOICES}
              />
            </Show>
          }
          nothing={NOTHING_SHOWN[shown().length === 0 ? show() : 'all']}
        />
      </Section>
      <Issues apps issues={issues()} />
    </>
  )
}

export function InsightsStores() {
  const vitals = useVitals()
  const apps = createMemo(() => asOne(vitals)?.apps ?? [], {
    // The same list may come back with other numbers in it.
    equals: false,
  })
  return (
    <Show
      when={vitals.data !== null}
      fallback={
        <Unread
          title="Store health did not load"
          onRetry={() => void vitals.refetch()}
        />
      }
    >
      <Show when={apps().length > 0} fallback={<NoStoreYet />}>
        <Stores apps={apps()} />
      </Show>
    </Show>
  )
}
