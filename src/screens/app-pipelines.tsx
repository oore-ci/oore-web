// An app's pipelines: how each stands, its last runs, and how long it takes.
import type { Build, Pipeline, Project } from '@oore/client/models'
import { createMemo, For, Show } from 'solid-js'
import { listState } from '../data/builds'
import { links } from '../data/links'
import { typicalRun } from '../data/pace'
import { sendsEvents, triggers, trouble } from '../data/pipelines'
import { byPipeline, runMarks, runsLine } from '../data/strips'
import { nowSeconds } from '../data/time'
import { Bad, Empty, Row, Section, Strip, took, type Act } from '../kit'

function PipelineRow(props: {
  pipeline: Pipeline
  sendsEvents: boolean
  /** Its last runs, newest first. */
  runs: Array<Build>
}) {
  const marks = createMemo(() => runMarks(props.runs, nowSeconds()))
  const wrong = () => trouble(props.pipeline)
  const meta = () =>
    props.pipeline.enabled ? triggers(props.pipeline, props.sendsEvents) : 'Off'
  /** How its newest build stands. */
  const state = () => {
    if (wrong()) return 'bad'
    const newest = props.runs[0]
    return newest ? listState(newest) : 'wait'
  }
  const usually = () => {
    const newest = props.runs.find((build) => build.status === 'succeeded')
    const typical = newest && typicalRun(newest, props.runs)
    return typical ? took(typical * 1000) : ''
  }
  return (
    <Row
      state={state()}
      title={props.pipeline.name}
      meta={
        <Show when={wrong()} fallback={meta()}>
          {(what) => <Bad>{what()}</Bad>}
        </Show>
      }
      href={links.pipeline(props.pipeline.project_id, props.pipeline.id)}
      drawing={<Strip label={runsLine(props.runs)} marks={marks()} />}
      end={{ text: usually() }}
    />
  )
}

export function Pipelines(props: {
  app: Project
  pipelines: Array<Pipeline>
  /** The app's builds, newest first. */
  builds: Array<Build>
  add?: Act
}) {
  const runs = createMemo(() => byPipeline(props.builds))
  return (
    <Show
      when={props.pipelines.length > 0}
      fallback={<Empty title="No pipelines yet" action={props.add} />}
    >
      <Section title="Pipelines" action={props.add}>
        <For each={props.pipelines} keyed={(pipeline) => pipeline.id}>
          {(pipeline) => (
            <PipelineRow
              pipeline={pipeline()}
              sendsEvents={sendsEvents(props.app)}
              runs={runs().get(pipeline().id) ?? []}
            />
          )}
        </For>
      </Section>
    </Show>
  )
}
