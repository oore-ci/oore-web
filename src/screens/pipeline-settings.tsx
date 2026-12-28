// Everything a pipeline can be told in Oore, on one page: its file, what
// starts it, and its limits. How it signs and publishes is in the file.
import type { Pipeline, Project } from '@oore/client/models'
import { createSignal, Show } from 'solid-js'
import { editOf } from '../data/pipeline-actions'
import { ruleEdit, sizeKinds, type RuleEdit } from '../data/pipeline-rules'
import { sendsEvents } from '../data/pipelines'
import { usePublishReadiness } from '../data/readiness'
import { minutesAhead } from '../data/time'
import { Field, Section } from '../kit'
import { InstallLinks } from './install-links'
import {
  Approval,
  Limits,
  PipelineRules,
  Sizes,
  Starts,
} from './pipeline-rules'
import { PipelineSecrets } from './pipeline-secrets'
import { PipelineSetup } from './pipeline-setup'
import { Findings } from './readiness'

function Editing(props: { pipeline: Pipeline; project: Project }) {
  const ahead = minutesAhead()
  const ready = usePublishReadiness(
    () => props.pipeline.id,
    () => true,
  )
  const [edit, setEdit] = createSignal(() => editOf(props.pipeline))
  const [rule, setRule] = createSignal(() =>
    ruleEdit(props.pipeline, 'starts', ahead),
  )
  const patch = (next: Partial<RuleEdit>) =>
    setRule((was) => ({ ...was, ...next }))
  const sheet = {
    patch,
    field:
      <Name extends keyof RuleEdit>(name: Name) =>
      (value: RuleEdit[Name]) =>
        patch({ [name]: value }),
    wrong: () => undefined,
  }
  return (
    <>
      <Section
        title="General"
        action={{ verb: 'Open file', onAct: () => undefined }}
      >
        <Field
          kind="text"
          label="Name"
          value={edit().name}
          onChange={(name) => setEdit((was) => ({ ...was, name }))}
        />
        <Field
          kind="code"
          label="File"
          value={edit().file}
          onChange={(file) => setEdit((was) => ({ ...was, file }))}
        />
      </Section>
      <Section title="Starts on">
        <Starts
          edit={rule()}
          events={sendsEvents(props.project)}
          sheet={sheet}
        />
      </Section>
      <Section title="Limits">
        <Approval edit={rule()} sheet={sheet} />
        <Limits edit={rule()} sheet={sheet} />
        <Field
          kind="number"
          label="Stop after"
          unit="minutes"
          value={edit().timeoutMinutes}
          onChange={(timeoutMinutes) =>
            setEdit((was) => ({ ...was, timeoutMinutes }))
          }
        />
        <Show when={sizeKinds(props.pipeline).length > 0}>
          <Sizes edit={rule()} sheet={sheet} pipeline={props.pipeline} />
        </Show>
      </Section>
      <PipelineSecrets pipeline={props.pipeline} />
      <Findings title="What the stores say" items={ready()} />
      <InstallLinks pipeline={props.pipeline} />
    </>
  )
}

export function PipelineSettings(props: {
  pipeline: Pipeline
  project: Project
  edits: boolean
}) {
  return (
    <Show
      when={props.edits}
      fallback={
        <>
          <PipelineSetup pipeline={props.pipeline} edits={false} />
          <PipelineRules
            pipeline={props.pipeline}
            project={props.project}
            edits={false}
          />
        </>
      }
    >
      <Editing pipeline={props.pipeline} project={props.project} />
    </Show>
  )
}
