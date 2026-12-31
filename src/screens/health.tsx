// The slower look: how builds went over a period, what got flaky or slow,
// and what the stores measure.
import type {
  BuildInsightsResponse,
  BuildTrendsResponse,
  ProjectBuildInsights,
} from '@oore/client/models'
import {
  getBuildInsightsOptions,
  getBuildTrendsOptions,
} from '@oore/client/solid-query'
import { useSearchParams } from '@solidjs/router'
import type { JSX } from '@solidjs/web'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, For, Show, untrack } from 'solid-js'
import { buildState } from '../data/builds'
import { optional, when } from '../data/cache'
import { client } from '../data/client'
import {
  failures,
  busiest,
  failingLine,
  failedLine,
  flakyLine,
  healthFigures,
  isCut,
  passed,
  periodLine,
  PERIODS,
  periodTitle,
  slowerLine,
  slowerSteps,
  typical,
  worstLine,
  type Period,
} from '../data/insights'
import { links } from '../data/links'
import { storeRows, storesLine } from '../data/store-table'
import { busiestDay, periodMarks } from '../data/strips'
import { dateName, nowSeconds, since } from '../data/time'
import { asOne } from '../data/as-one'
import { useVitals } from '../data/use-vitals'
import {
  Badge,
  Chart,
  Empty,
  Lines,
  Page,
  Row,
  scaleTop,
  Section,
  Stats,
  Table,
  Tabs,
  Views,
  type Column,
  type Picked,
} from '../kit'
import { InsightsStores } from './insights-stores'
import { useTabParam } from './screen-helpers'
import { Unread } from './empty-states'

const UTC_OFFSET = -new Date().getTimezoneOffset()

/** Beside the name on a phone, where the rate has no column. */
const succeeded = (totals: ProjectBuildInsights['totals']) => {
  const rate = passed(totals)
  return rate && `${rate} succeeded`
}

const apps: [
  Column<ProjectBuildInsights>,
  ...Array<Column<ProjectBuildInsights>>,
] = [
  {
    title: 'App',
    cell: (app) => (
      <Lines phone={{ under: [succeeded(app.totals)] }}>
        {app.project_name}
      </Lines>
    ),
    sort: (a, b) => a.project_name.localeCompare(b.project_name),
  },
  {
    title: 'Success rate',
    cell: (app) => passed(app.totals) ?? '–',
    sort: (a, b) => (a.totals.success_rate ?? 0) - (b.totals.success_rate ?? 0),
  },
  {
    title: 'Builds',
    cell: (app) => app.totals.finished,
    sort: (a, b) => a.totals.finished - b.totals.finished,
  },
  {
    title: 'Failed',
    cell: (app) => failures(app.totals),
    sort: (a, b) => failures(a.totals) - failures(b.totals),
  },
  {
    title: 'Median time',
    cell: typical,
    sort: (a, b) =>
      (b.duration.p50_seconds ?? 0) - (a.duration.p50_seconds ?? 0),
  },
  {
    title: 'Last build',
    keep: true,
    cell: (app) => (
      <Lines phone={{ under: [since(app.last_finished_at)] }}>
        <Badge is={buildState(app.last_status)} />
      </Lines>
    ),
  },
  {
    title: 'Built',
    cell: (app) => since(app.last_finished_at),
    sort: (a, b) => b.last_finished_at - a.last_finished_at,
  },
]

type Failing = BuildInsightsResponse['failing_pipelines'][number]

const pipelines: [Column<Failing>, ...Array<Column<Failing>>] = [
  {
    title: 'Pipeline',
    cell: (pipeline) => (
      <Lines phone={{ under: [failingLine(pipeline)] }}>
        {pipeline.pipeline_name}
      </Lines>
    ),
    sort: (a, b) => a.pipeline_name.localeCompare(b.pipeline_name),
  },
  {
    title: 'App',
    cut: true,
    cell: (pipeline) => pipeline.project_name,
    sort: (a, b) => a.project_name.localeCompare(b.project_name),
  },
  {
    title: 'Failed',
    cell: (pipeline) => pipeline.failures,
    sort: (a, b) => a.failures - b.failures,
  },
  {
    title: 'Builds',
    cell: (pipeline) => pipeline.finished,
    sort: (a, b) => a.finished - b.finished,
  },
  {
    title: 'Failed in a row',
    cell: (pipeline) => pipeline.current_streak,
    sort: (a, b) => a.current_streak - b.current_streak,
  },
  {
    title: 'State',
    keep: true,
    cell: (pipeline) =>
      pipeline.current_streak > 0 ? (
        <Badge is="bad" text="Failing" />
      ) : (
        <Badge is="none" text="Recovered" />
      ),
  },
]

const BY = ['apps', 'pipelines'] as const
const BY_CHOICES = [
  { id: 'apps', title: 'Apps' },
  { id: 'pipelines', title: 'Failing pipelines' },
]

/** The same builds by app, or by the pipelines that failed. */
function Results(props: { insights: BuildInsightsResponse }) {
  const [by, setBy] = useTabParam(BY, 'apps', 'show')
  const failing = () => props.insights.failing_pipelines
  const aside = () => {
    if (by() === 'pipelines') return worstLine(failing())
    return isCut(props.insights.projects) ? '50 busiest' : undefined
  }
  return (
    <Section
      title="Build success"
      aside={aside()}
      views={
        <Views
          label="Results by"
          value={by()}
          onChange={setBy}
          options={BY_CHOICES}
        />
      }
      bare
    >
      <Show
        when={by() === 'pipelines'}
        fallback={
          <Table
            label="Build success"
            find={{ label: 'Search apps', text: (app) => app.project_name }}
            columns={apps}
            items={busiest(props.insights.projects)}
            id={(app) => app.project_id}
            app={(app) => ({ id: app.project_id, name: app.project_name })}
            href={(app) => links.app(app.project_id)}
          />
        }
      >
        <Table
          label="Failing pipelines"
          columns={pipelines}
          items={failing()}
          id={(pipeline) => pipeline.pipeline_id}
          app={(pipeline) => ({
            id: pipeline.project_id,
            name: pipeline.project_name,
          })}
          href={(pipeline) => links.build(pipeline.last_failed_build_id)}
          nothing="No failures"
        />
      </Show>
    </Section>
  )
}

function Builds(props: { insights: BuildInsightsResponse }) {
  const days = () => props.insights.daily
  const top = createMemo(() => scaleTop(busiestDay(days())))
  const marks = createMemo(() => periodMarks(days(), top()))
  return (
    <Show
      when={props.insights.projects.length > 0}
      fallback={<Empty title="No builds in this period" />}
    >
      <Stats of={healthFigures(props.insights)} />
      <Section title="Builds per day">
        <Chart
          label={failedLine(props.insights)}
          marks={marks()}
          top={top()}
          ends={[dateName(days()[0]?.day_start ?? 0), 'Today']}
        />
      </Section>
      <Results insights={props.insights} />
    </Show>
  )
}

function Trends(props: { trends: BuildTrendsResponse }) {
  const flaky = () => props.trends.flaky_tests
  const slower = createMemo(() => slowerSteps(props.trends.slower_steps))
  return (
    <Show
      when={flaky().length + slower().length > 0}
      fallback={<Empty title="Nothing got flaky or slower" />}
    >
      <Show when={flaky().length > 0}>
        <Section title="Flaky tests" count={flaky().length}>
          <For
            each={flaky()}
            keyed={(found) =>
              `${found.pipeline_id} ${found.suite} ${found.name}`
            }
          >
            {(found) => (
              <Row
                app={{ id: found().project_id, name: found().project_name }}
                title={found().name}
                meta={`${found().project_name} · ${found().pipeline_name}`}
                href={links.build(found().failed_build_id)}
                end={{ text: flakyLine(found()) }}
              />
            )}
          </For>
        </Section>
      </Show>
      <Show when={slower().length > 0}>
        <Section title="Slower steps" count={slower().length}>
          <For
            each={slower()}
            keyed={(step) => `${step.pipeline_id} ${step.step}`}
          >
            {(step) => (
              <Row
                app={{ id: step().project_id, name: step().project_name }}
                title={step().step}
                meta={`${step().project_name} · ${step().pipeline_name} · ${step().builds} builds`}
                href={links.pipeline(step().project_id, step().pipeline_id)}
                end={{ text: slowerLine(step()) }}
              />
            )}
          </For>
        </Section>
      </Show>
    </Show>
  )
}

/** An answer, or the word that it did not come. */
function Answered<Answer>(props: {
  title: string
  of: {
    readonly data: Answer | null | undefined
    refetch: () => Promise<object>
  }
  children: (answer: () => NonNullable<Answer>) => JSX.Element
}) {
  return (
    <Show
      when={props.of.data !== null}
      fallback={
        <Unread title={props.title} onRetry={() => void props.of.refetch()} />
      }
    >
      <Show when={props.of.data}>{(answer) => props.children(answer)}</Show>
    </Show>
  )
}

const TABS = ['builds', 'trends', 'crashes'] as const

export default function Health() {
  const [search, setSearch] = useSearchParams()
  const one = (value: string | Array<string> | undefined) =>
    Array.isArray(value) ? value[0] : value
  const days = (): Period =>
    PERIODS.find((period) => String(period) === one(search.days)) ?? 7
  const [tab, setTab] = useTabParam(TABS, 'builds', 'tab', [
    ['stores', 'crashes'],
  ])

  const insights = useQuery(() =>
    optional(
      getBuildInsightsOptions({
        client: client(),
        // Days begin at the reader's midnight, not at Greenwich's.
        query: { days: days(), utc_offset_minutes: UTC_OFFSET },
      }),
    ),
  )
  const trends = useQuery(() =>
    when(
      optional(
        getBuildTrendsOptions({ client: client(), query: { days: days() } }),
      ),
      tab() === 'trends',
    ),
  )
  const vitals = useVitals()
  const storesMeta = createMemo(() => {
    // Only the crashes tab says it, and with many apps it takes a while.
    if (tab() !== 'crashes') return undefined
    const told = vitals.isSuccess ? asOne(vitals)?.apps : undefined
    const now = nowSeconds()
    return told && untrack(() => storesLine(told, storeRows(told), now))
  })
  const builds = () => periodLine(days(), nowSeconds())
  const picks = (): Array<Picked> => [
    {
      label: 'Period',
      value: String(days()),
      options: PERIODS.map((period) => ({
        id: String(period),
        title: periodTitle(period),
      })),
      onChange: (period) => {
        setSearch({ days: period === '7' ? undefined : period })
      },
    },
  ]
  /** The stores measure their own 28 days, whatever period is picked. */
  const stores = () => tab() === 'crashes'
  return (
    <Page
      title="Health"
      picks={stores() ? [] : picks()}
      meta={stores() ? (storesMeta() ?? periodTitle(28)) : builds()}
    >
      <Tabs
        label="Health"
        value={tab()}
        onChange={setTab}
        tabs={[
          {
            id: 'builds',
            title: 'Builds',
            body: () => (
              <Answered title="Builds did not load" of={insights}>
                {(found) => <Builds insights={found()} />}
              </Answered>
            ),
          },
          {
            id: 'trends',
            title: 'Flaky and slow',
            body: () => (
              <Answered title="Flaky tests did not load" of={trends}>
                {(found) => <Trends trends={found()} />}
              </Answered>
            ),
          },
          {
            id: 'crashes',
            title: 'Crashes',
            body: () => <InsightsStores />,
          },
        ]}
      />
    </Page>
  )
}
