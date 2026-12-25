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
  buildsLine,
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
  Columns,
  Empty,
  Lines,
  Page,
  Row,
  scaleTop,
  Section,
  Stats,
  Table,
  Tabs,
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
    cell: (app) => buildsLine(app.totals),
    sort: (a, b) => a.totals.finished - b.totals.finished,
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
      <Lines sub={since(app.last_finished_at)}>
        <Badge is={buildState(app.last_status)} />
      </Lines>
    ),
  },
]

function Failing(props: { insights: BuildInsightsResponse }) {
  const failing = () => props.insights.failing_pipelines
  return (
    <Section title="Failures by pipeline" aside={worstLine(failing())}>
      <For
        each={failing()}
        keyed={(pipeline) => pipeline.pipeline_id}
        fallback={<Empty title="No failures" />}
      >
        {(pipeline) => (
          <Row
            title={`${pipeline().project_name} · ${pipeline().pipeline_name}`}
            meta={failingLine(pipeline())}
            href={links.build(pipeline().last_failed_build_id)}
            badge={
              pipeline().current_streak > 0
                ? { is: 'bad', text: 'Failing' }
                : { is: 'none', text: 'Recovered' }
            }
          />
        )}
      </For>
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
      <Columns side={<Failing insights={props.insights} />}>
        <Section title="Builds per day">
          <Chart
            label={failedLine(props.insights)}
            marks={marks()}
            top={top()}
            ends={[dateName(days()[0]?.day_start ?? 0), 'Today']}
          />
        </Section>
      </Columns>
      <Section
        title="Build success"
        aside={isCut(props.insights.projects) ? '50 busiest' : undefined}
        bare
      >
        <Table
          label="Build success"
          find={{ label: 'Search apps', text: (app) => app.project_name }}
          columns={apps}
          items={busiest(props.insights.projects)}
          id={(app) => app.project_id}
          app={(app) => ({ id: app.project_id, name: app.project_name })}
          href={(app) => links.app(app.project_id)}
        />
      </Section>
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

const TABS = ['builds', 'trends', 'stores'] as const

export default function Insights() {
  const [search, setSearch] = useSearchParams()
  const one = (value: string | Array<string> | undefined) =>
    Array.isArray(value) ? value[0] : value
  const days = (): Period =>
    PERIODS.find((period) => String(period) === one(search.days)) ?? 7
  const [tab, setTab] = useTabParam(TABS, 'builds')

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
    const told = vitals.isSuccess ? asOne(vitals)?.apps : undefined
    const now = nowSeconds()
    return told && untrack(() => storesLine(told, storeRows(told), now))
  })
  const builds = () =>
    periodLine(
      insights.isSuccess ? (insights.data ?? undefined) : undefined,
      days(),
      nowSeconds(),
    )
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
  const stores = () => tab() === 'stores'
  return (
    <Page
      title="Insights"
      picks={stores() ? [] : picks()}
      meta={stores() ? (storesMeta() ?? periodTitle(28)) : builds()}
    >
      <Tabs
        label="Insights"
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
            title: 'Trends',
            body: () => (
              <Answered title="Trends did not load" of={trends}>
                {(found) => <Trends trends={found()} />}
              </Answered>
            ),
          },
          {
            id: 'stores',
            title: 'Stores',
            body: () => <InsightsStores />,
          },
        ]}
      />
    </Page>
  )
}
