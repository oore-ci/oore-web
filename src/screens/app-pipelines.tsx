// An app's pipelines: how each stands, its last runs, and how long it takes.
import type { Build, Pipeline, Project } from '@oore/client/models'
import { createMemo, Show } from 'solid-js'
import { statusWord } from '../data/build-cells'
import { listState } from '../data/builds'
import { links } from '../data/links'
import { typicalRun } from '../data/pace'
import { sendsEvents, triggers, trouble, troubleWord } from '../data/pipelines'
import { byPipeline, runMarks, runsLine } from '../data/strips'
import { nowSeconds, since } from '../data/time'
import {
  Badge,
  Empty,
  Lines,
  Section,
  Strip,
  Table,
  took,
  type Act,
  type Column,
} from '../kit'

export function Pipelines(props: {
  app: Project
  pipelines: Array<Pipeline>
  /** The app's builds, newest first. */
  builds: Array<Build>
  add?: Act
  /** Given when they did not load. */
  onRetry?: () => void
}) {
  const runs = createMemo(() => byPipeline(props.builds))
  const runsOf = (pipeline: Pipeline) => runs().get(pipeline.id) ?? []
  const startsOn = (pipeline: Pipeline) =>
    triggers(pipeline, sendsEvents(props.app))
  const usually = (pipeline: Pipeline) => {
    const all = runsOf(pipeline)
    const newest = all.find((build) => build.status === 'succeeded')
    const typical = newest && typicalRun(newest, all)
    return typical ? took(typical * 1000) : '–'
  }
  const columns: [Column<Pipeline>, ...Array<Column<Pipeline>>] = [
    {
      title: 'Pipeline',
      grow: 2,
      cell: (pipeline) => (
        <Lines
          phone={{
            under: [trouble(pipeline) ?? startsOn(pipeline)],
          }}
        >
          {pipeline.name}
        </Lines>
      ),
      sort: (a, b) => a.name.localeCompare(b.name),
    },
    { title: 'Starts on', grow: 2, cut: true, spare: true, cell: startsOn },
    {
      title: 'Status',
      cell: (pipeline) => (
        <Show
          when={trouble(pipeline)}
          fallback={
            <Badge
              is={pipeline.enabled ? 'ok' : 'wait'}
              text={pipeline.enabled ? 'Enabled' : 'Off'}
            />
          }
        >
          <Badge is="bad" text="Needs a fix" />
        </Show>
      ),
    },
    {
      title: 'Problem',
      has: (pipeline) => troubleWord(pipeline) !== undefined,
      cell: (pipeline) => troubleWord(pipeline) ?? '–',
    },
    {
      title: 'Last build',
      keep: true,
      cell: (pipeline) => {
        const newest = runsOf(pipeline)[0]
        return newest ? (
          <Lines phone={{ under: [since(newest.created_at)] }}>
            <Badge is={listState(newest)} text={statusWord(newest)} />
          </Lines>
        ) : (
          '–'
        )
      },
    },
    {
      title: 'Built',
      cell: (pipeline) => {
        const newest = runsOf(pipeline)[0]
        return newest ? since(newest.created_at) : 'Never'
      },
    },
    { title: 'Usually takes', spare: true, cell: usually },
    {
      title: 'Last runs',
      cell: (pipeline) => (
        <Strip
          label={runsLine(runsOf(pipeline))}
          marks={runMarks(runsOf(pipeline), nowSeconds())}
        />
      ),
    },
  ]
  return (
    <Show
      when={props.pipelines.length > 0}
      fallback={
        <Show
          when={props.onRetry}
          fallback={<Empty title="No pipelines yet" action={props.add} />}
        >
          {(retry) => (
            <Empty
              title="The pipelines did not load"
              action={{ verb: 'Try again', onAct: retry() }}
            />
          )}
        </Show>
      }
    >
      <Section title="Pipelines" action={props.add} bare>
        <Table
          label="Pipelines"
          columns={columns}
          items={props.pipelines}
          id={(pipeline) => pipeline.id}
          href={(pipeline) => links.pipeline(pipeline.project_id, pipeline.id)}
        />
      </Section>
    </Show>
  )
}
