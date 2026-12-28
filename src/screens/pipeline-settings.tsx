// Everything a pipeline can be told in Oore, on one page: its file, what
// starts it, and its limits. How it signs and publishes is in the file, so
// that is only read here.
import type {
  Pipeline,
  PipelineWorkflowSummary,
  Project,
} from '@oore/client/models'
import { createMemo, createSignal, For, Show } from 'solid-js'
import { changes, editOf, usePipelineActions } from '../data/pipeline-actions'
import {
  changedRules,
  ruleEdit,
  ruleError,
  sizeKinds,
  type RuleEdit,
} from '../data/pipeline-rules'
import { workflowLine } from '../data/pipeline-setup'
import { ownBuild, sendsEvents } from '../data/pipelines'
import { usePublishReadiness } from '../data/readiness'
import { minutesAhead } from '../data/time'
import { Field, Row, Section, useUnsaved, type Act } from '../kit'
import { InstallLinks } from './install-links'
import { PipelineBuilds } from './pipeline-builds'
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
import { useActionRunner, useUnsavedDraft } from './screen-helpers'

const opens = (href: string | undefined): Act | undefined =>
  href ? { verb: 'Open file', href } : undefined

/** What the repository's file says, a row for each of its workflows. */
function FromFile(props: {
  workflows: ReadonlyArray<PipelineWorkflowSummary>
  href: string | undefined
}) {
  return (
    <Show when={props.workflows.length > 0}>
      <Section title="From the file" action={opens(props.href)}>
        <For each={props.workflows} keyed={(workflow) => workflow.name}>
          {(workflow) => {
            const line = createMemo(() => workflowLine(workflow()))
            return (
              <Row
                state={line().bad ? 'bad' : undefined}
                title={workflow().name}
                meta={line().text}
                end={{ text: workflow().triggers.join(', ') }}
              />
            )
          }}
        </For>
      </Section>
    </Show>
  )
}

function Editing(props: {
  pipeline: Pipeline
  project: Project
  file: string | undefined
}) {
  const ahead = minutesAhead()
  const runner = useActionRunner()
  const actions = usePipelineActions(() => props.pipeline.id)
  const general = useUnsavedDraft(() => editOf(props.pipeline))
  const before = () => ruleEdit(props.pipeline, 'starts', ahead)
  const [typed, setTyped] = createSignal<RuleEdit>()
  const rules = () => typed() ?? before()
  const patch = (next: Partial<RuleEdit>) =>
    setTyped((was) => ({ ...(was ?? before()), ...next }))
  const [tried, setTried] = createSignal(false)
  const sheet = {
    patch,
    field:
      <Name extends keyof RuleEdit>(name: Name) =>
      (value: RuleEdit[Name]) =>
        patch({ [name]: value }),
    wrong: (name: keyof RuleEdit) => {
      const found = tried() ? ruleError(rules(), ahead) : undefined
      return found?.[0] === name ? found[1] : undefined
    },
  }
  const unnamed = () => general.now().name.trim() === ''
  const changed = createMemo(() => {
    const was = editOf(props.pipeline)
    const now = general.now()
    const fields = [
      was.name !== now.name,
      was.file !== now.file,
      was.workflow !== now.workflow,
      was.timeoutMinutes !== now.timeoutMinutes,
    ].filter(Boolean).length
    const sent = changedRules(props.pipeline, before(), rules(), ahead)
    // A cron line that cannot be read yet is a change too.
    const broken = ruleError(rules(), ahead) ? 1 : 0
    const body = fields > 0 ? changes(props.pipeline, now) : {}
    return {
      count: fields + Math.max(Object.keys(sent).length, broken),
      body: { ...body, ...sent },
    }
  })
  const discard = () => {
    general.discard()
    setTyped(undefined)
    setTried(false)
  }
  const save = async () => {
    setTried(true)
    if (unnamed() || ruleError(rules(), ahead) || changed().count === 0) return
    const saved = await runner.run(
      () => actions.update.mutate(changed().body),
      {
        done: `${general.now().name.trim()} saved`,
        failed: 'Could not save the pipeline',
      },
    )
    if (saved) discard()
  }
  useUnsaved(() => ({
    count: changed().count,
    pending: actions.update.isPending,
    onDiscard: discard,
    onSave: () => void save(),
  }))
  return (
    <>
      <Section title="General" action={opens(props.file)}>
        <Field
          kind="text"
          label="Name"
          value={general.now().name}
          error={unnamed() ? 'Name the pipeline' : undefined}
          onChange={general.set('name')}
          onEnter={() => void save()}
        />
        <Field
          kind="code"
          label="File"
          value={general.now().file}
          onChange={general.set('file')}
          onEnter={() => void save()}
        />
        <Field
          kind="code"
          label="Workflow"
          placeholder="Any"
          value={general.now().workflow}
          onChange={general.set('workflow')}
          onEnter={() => void save()}
        />
      </Section>
      <Section title="Starts on">
        <Starts
          edit={rules()}
          events={sendsEvents(props.project)}
          sheet={sheet}
        />
      </Section>
      <Section title="Limits">
        <Approval edit={rules()} sheet={sheet} />
        <Limits edit={rules()} sheet={sheet} />
        <Field
          kind="number"
          label="Stop after"
          unit="minutes"
          value={general.now().timeoutMinutes}
          onChange={general.set('timeoutMinutes')}
        />
        <Show when={sizeKinds(props.pipeline).length > 0}>
          <Sizes edit={rules()} sheet={sheet} pipeline={props.pipeline} />
        </Show>
      </Section>
    </>
  )
}

/** What else belongs to the pipeline and is changed where it stands. */
function Beside(props: { pipeline: Pipeline }) {
  const ready = usePublishReadiness(
    () => props.pipeline.id,
    () => true,
  )
  return (
    <>
      <Show when={ownBuild(props.pipeline)}>
        {(line) => (
          <Section title="Until there is a file">
            <PipelineBuilds pipeline={props.pipeline} line={line()} edits />
          </Section>
        )}
      </Show>
      <PipelineSecrets pipeline={props.pipeline} />
      <Findings title="What the stores say" items={ready()} />
      <InstallLinks pipeline={props.pipeline} />
    </>
  )
}

export function PipelineSettings(props: {
  pipeline: Pipeline
  project: Project
  workflows: ReadonlyArray<PipelineWorkflowSummary>
  /** The file in the repository, where its host is known. */
  file: string | undefined
  edits: boolean
}) {
  return (
    <Show
      when={props.edits}
      fallback={
        <>
          <PipelineSetup pipeline={props.pipeline} edits={false} />
          <PipelineRules pipeline={props.pipeline} project={props.project} />
          <FromFile workflows={props.workflows} href={props.file} />
        </>
      }
    >
      <Editing
        pipeline={props.pipeline}
        project={props.project}
        file={props.file}
      />
      <FromFile workflows={props.workflows} href={undefined} />
      <Beside pipeline={props.pipeline} />
    </Show>
  )
}
