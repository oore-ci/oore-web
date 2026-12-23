// The slower look: how builds went over a period, what got flaky or slow,
// and what the stores measure.
import type {
  BuildInsightsResponse,
  BuildTrendsResponse,
  ProjectBuildInsights,
  StoreVitalsResponse,
} from '@oore/client/models'
import {
  getBuildInsightsOptions,
  getBuildTrendsOptions,
  getStoreVitalsOptions,
} from '@oore/client/solid-query'
import { useSearchParams } from '@solidjs/router'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, For, Show } from 'solid-js'
import { buildState } from '../data/builds'
import { scoped, when } from '../data/cache'
import { client } from '../data/client'
import {
  buildsLine,
  busiest,
  failingLine,
  failedLine,
  healthFigures,
  passed,
  PERIODS,
  periodTitle,
  slowerLine,
  typical,
  type Period,
} from '../data/insights'
import {
  issuesOf,
  overLine,
  readings,
  storeName,
  vitalsLine,
  vitalsTrouble,
} from '../data/health'
import { links } from '../data/links'
import { busiestDay, periodMarks } from '../data/strips'
import { dayName, nowSeconds, since } from '../data/time'
import {
  Bad,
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
  Strip,
  Table,
  Tabs,
  type Column,
  type Picked,
} from '../kit'
import { Issues, useStoreCheck } from './app-health'
import { useTabParam } from './screen-helpers'

const UTC_OFFSET = -new Date().getTimezoneOffset()

const apps: [
  Column<ProjectBuildInsights>,
  ...Array<Column<ProjectBuildInsights>>,
] = [
  { title: 'App', cell: (app) => app.project_name },
  {
    title: 'Success rate',
    keep: true,
    cell: (app) => passed(app.totals) ?? '–',
    sort: (a, b) => (a.totals.success_rate ?? 0) - (b.totals.success_rate ?? 0),
  },
  {
    title: 'Builds',
    cell: (app) => buildsLine(app.totals),
    sort: (a, b) => a.totals.finished - b.totals.finished,
  },
  { title: 'Median time', cell: typical },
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
    <Section title="Failures by pipeline">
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
            ends={[dayName(days()[0]?.day_start ?? 0), 'Today']}
          />
        </Section>
      </Columns>
      <Section title="App health" bare>
        <Table
          label="App health"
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
  const slower = () => props.trends.slower_steps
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
                end={{
                  text:
                    found().occurrences === 1
                      ? 'Flipped once'
                      : `Flipped ${found().occurrences} times`,
                }}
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
                meta={`${step().project_name} · ${step().pipeline_name}`}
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

function Stores(props: { vitals: StoreVitalsResponse }) {
  const check = useStoreCheck(() => undefined)
  return (
    <Show
      when={props.vitals.apps.length > 0}
      fallback={<Empty title="No store is connected" />}
    >
      <Section title="Stores" action={check()}>
        <For
          each={props.vitals.apps}
          keyed={(app) =>
            `${app.project_id} ${app.store} ${app.app_identifier}`
          }
        >
          {(app) => {
            const trouble = () => vitalsTrouble(app())
            return (
              <Row
                app={{ id: app().project_id, name: app().project_name }}
                state={trouble() ? 'bad' : 'none'}
                title={app().project_name}
                meta={
                  app().error ?? (
                    <>
                      {storeName(app())}
                      {' · '}
                      {vitalsLine(app()) ?? 'Nothing measured yet'}
                      <Show when={overLine(app())}>
                        {(over) => (
                          <>
                            {' · '}
                            <Bad>{over()}</Bad>
                          </>
                        )}
                      </Show>
                    </>
                  )
                }
                href={links.appHealth(app().project_id)}
                drawing={
                  <Show when={readings(app())[0]}>
                    {(first) => (
                      <Strip
                        label={`${first().title}, ${first().moved}`}
                        marks={first().marks}
                      />
                    )}
                  </Show>
                }
              />
            )
          }}
        </For>
      </Section>
      <Issues apps issues={issuesOf(props.vitals.apps, nowSeconds())} />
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
    scoped(
      getBuildInsightsOptions({
        client: client(),
        // Days begin at the reader's midnight, not at Greenwich's.
        query: { days: days(), utc_offset_minutes: UTC_OFFSET },
      }),
    ),
  )
  const trends = useQuery(() =>
    when(
      scoped(
        getBuildTrendsOptions({ client: client(), query: { days: days() } }),
      ),
      tab() === 'trends',
    ),
  )
  const vitals = useQuery(() =>
    when(
      scoped(getStoreVitalsOptions({ client: client() })),
      tab() === 'stores',
    ),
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
      meta={stores() ? 'Last 28 days' : undefined}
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
              <Show when={insights.data}>
                {(found) => <Builds insights={found()} />}
              </Show>
            ),
          },
          {
            id: 'trends',
            title: 'Trends',
            body: () => (
              <Show when={trends.data}>
                {(found) => <Trends trends={found()} />}
              </Show>
            ),
          },
          {
            id: 'stores',
            title: 'Stores',
            body: () => (
              <Show when={vitals.data}>
                {(found) => <Stores vitals={found()} />}
              </Show>
            ),
          },
        ]}
      />
    </Page>
  )
}
