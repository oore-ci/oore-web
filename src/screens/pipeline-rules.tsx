// The rules a pipeline builds by: in words, and the fields that change them:
// when it starts, who lets it through, how many at once, how big.
import type { Pipeline, Project } from '@oore/client/models'
import { For, Show } from 'solid-js'
import {
  approvalLine,
  EVERY_START,
  HOURS,
  limitsLine,
  scheduleLine,
  sizeKinds,
  sizesLine,
  START_EVENTS,
  TIMES,
  type RuleEdit,
} from '../data/pipeline-rules'
import { sendsEvents, triggers } from '../data/pipelines'
import { minutesAhead } from '../data/time'
import { Field, Row, Section } from '../kit'

/** The rules in words, for people who cannot change them. */
export function PipelineRules(props: { pipeline: Pipeline; project: Project }) {
  const ahead = minutesAhead()
  const starts = () => {
    const { schedules, ...config } = props.pipeline.trigger_config
    const plan = scheduleLine(schedules ?? [], ahead)
    const events = sendsEvents(props.project)
      ? triggers({ ...props.pipeline, trigger_config: config }, true)
      : undefined
    return [events, plan].filter(Boolean).join(' · ') || 'Run by hand'
  }
  const rows = () =>
    [
      { title: 'Starts on', line: starts() },
      { title: 'Approval', line: approvalLine(props.pipeline.approval) },
      { title: 'Together', line: limitsLine(props.pipeline.concurrency) },
      { title: 'App size', line: sizesLine(props.pipeline.size_budget) },
    ].filter((row) => row.line)
  return (
    <Section title="Rules">
      <For each={rows()} keyed={(row) => row.title}>
        {(row) => <Row title={row().title} meta={row().line} />}
      </For>
    </Section>
  )
}

interface PartProps {
  edit: RuleEdit
  sheet: {
    patch: (next: Partial<RuleEdit>) => void
    field: <Name extends keyof RuleEdit>(
      name: Name,
    ) => (value: RuleEdit[Name]) => void
    wrong: (name: keyof RuleEdit) => string | undefined
  }
}

export function Starts(props: PartProps & { events: boolean }) {
  const timed = () => !['never', 'cron'].includes(props.edit.every)
  return (
    <>
      <Show when={props.events}>
        <Field
          kind="checks"
          label="Events"
          value={props.edit.events}
          options={START_EVENTS}
          onChange={props.sheet.field('events')}
        />
        <Field
          kind="code"
          label="Branches"
          placeholder="main, release/*"
          value={props.edit.branches}
          onChange={props.sheet.field('branches')}
        />
        <Field
          kind="code"
          label="Tags"
          placeholder="v*"
          value={props.edit.tags}
          onChange={props.sheet.field('tags')}
        />
        <Field
          kind="code"
          label="Only when these files change"
          placeholder="lib/**, pubspec.yaml"
          value={props.edit.paths}
          onChange={props.sheet.field('paths')}
        />
        <Field
          kind="code"
          label="Not when only these change"
          placeholder="docs/**, *.md"
          value={props.edit.ignored}
          onChange={props.sheet.field('ignored')}
        />
      </Show>
      <Field
        kind="select"
        label="On a schedule"
        value={props.edit.every}
        options={TIMES}
        onChange={props.sheet.field('every')}
      />
      <Show when={timed()}>
        <Field
          kind="select"
          label="At, in your time"
          value={props.edit.hour}
          options={HOURS}
          onChange={props.sheet.field('hour')}
        />
        <Field
          kind="code"
          label="Branch to build"
          placeholder="The app’s default branch"
          value={props.edit.branch}
          onChange={props.sheet.field('branch')}
        />
      </Show>
      <Show when={props.edit.every === 'cron'}>
        <Field
          kind="long"
          label="Cron lines in UTC, then a branch"
          placeholder="0 3 * * 1 main"
          value={props.edit.lines}
          error={props.sheet.wrong('lines')}
          onChange={props.sheet.field('lines')}
        />
      </Show>
    </>
  )
}

export function Approval(props: PartProps) {
  return (
    <>
      <Field
        kind="toggle"
        label="A maintainer approves builds first"
        value={props.edit.asks}
        onChange={props.sheet.field('asks')}
      />
      <Show when={props.edit.asks}>
        <Field
          kind="checks"
          label="Only for these, or for every build"
          value={props.edit.asksFor}
          options={EVERY_START}
          onChange={props.sheet.field('asksFor')}
        />
        <Field
          kind="number"
          label="Cancel when nobody answers in"
          unit="hours"
          value={props.edit.waits}
          onChange={props.sheet.field('waits')}
        />
      </Show>
    </>
  )
}

export function Limits(props: PartProps) {
  return (
    <>
      <Field
        kind="toggle"
        label="Cancel older builds of the same branch"
        value={props.edit.replaces}
        onChange={props.sheet.field('replaces')}
      />
      <Field
        kind="number"
        label="Builds at once"
        none="No limit"
        value={props.edit.atOnce}
        onChange={props.sheet.field('atOnce')}
      />
    </>
  )
}

export function Sizes(props: PartProps & { pipeline: Pipeline }) {
  return (
    <>
      <For each={sizeKinds(props.pipeline)} keyed={(kind) => kind.id}>
        {(kind) => (
          <Field
            kind="number"
            label={`${kind().title} up to`}
            unit="MB"
            none="No limit"
            value={props.edit.sizes.get(kind().id) ?? 0}
            onChange={(size) =>
              props.sheet.patch({
                sizes: new Map(props.edit.sizes).set(kind().id, size),
              })
            }
          />
        )}
      </For>
      <Field
        kind="number"
        label="Bigger than the last build by"
        unit="%"
        none="No limit"
        value={props.edit.growth}
        onChange={props.sheet.field('growth')}
      />
      <Field
        kind="toggle"
        label="Fail the build when over"
        value={props.edit.fails}
        onChange={props.sheet.field('fails')}
      />
    </>
  )
}
