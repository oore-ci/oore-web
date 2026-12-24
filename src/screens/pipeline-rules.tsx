// The rules a pipeline builds by, a row each, and the sheet that changes
// one: when it starts, who lets it through, how many at once, how big.
import type { Pipeline, Project } from '@oore/client/models'
import { For, Match, Show, Switch } from 'solid-js'
import { usePipelineActions } from '../data/pipeline-actions'
import {
  approvalLine,
  EVERY_START,
  HOURS,
  limitsLine,
  ruleChanges,
  ruleEdit,
  ruleError,
  scheduleLine,
  sizeKinds,
  sizesLine,
  START_EVENTS,
  TIMES,
  type RuleEdit,
  type RulePart,
} from '../data/pipeline-rules'
import { sendsEvents, triggers } from '../data/pipelines'
import { minutesAhead } from '../data/time'
import { Button, Field, Row, Section, Sheet, useOverlays } from '../kit'
import { useSheetDraft } from './screen-helpers'

const TITLES = {
  starts: 'Starts on',
  approval: 'Approval',
  limits: 'Together',
  sizes: 'App size',
} satisfies Record<RulePart, string>

export function PipelineRules(props: {
  pipeline: Pipeline
  project: Project
  edits: boolean
}) {
  const overlays = useOverlays()
  const actions = usePipelineActions(() => props.pipeline.id)
  const sheet = useSheetDraft<RuleEdit>(actions.update)
  const ahead = minutesAhead()
  const pipeline = () => props.pipeline

  const starts = () => {
    const { schedules, ...config } = pipeline().trigger_config
    const plan = scheduleLine(schedules ?? [], ahead)
    const events = sendsEvents(props.project)
      ? triggers({ ...pipeline(), trigger_config: config }, true)
      : undefined
    return [events, plan].filter(Boolean).join(' · ') || 'Run by hand'
  }
  const rows = (): Array<{ part: RulePart; line: string | undefined }> => [
    { part: 'starts', line: starts() },
    { part: 'approval', line: approvalLine(pipeline().approval) },
    { part: 'limits', line: limitsLine(pipeline().concurrency) },
    ...(sizeKinds(pipeline()).length > 0
      ? [
          {
            part: 'sizes' as const,
            line: sizesLine(pipeline().size_budget),
          },
        ]
      : []),
  ]
  const save = async () => {
    const now = sheet.draft()
    if (!now) return
    const wrong = ruleError(now, ahead)
    if (wrong) {
      sheet.refuse(...wrong)
      return
    }
    await sheet.submit(
      () => actions.update.mutate(ruleChanges(pipeline(), now, ahead)),
      () => overlays.notify(`${props.pipeline.name} saved`),
    )
  }
  return (
    <Section title="Rules">
      <For
        each={rows().filter((row) => row.line || props.edits)}
        keyed={(row) => row.part}
      >
        {(row) => (
          <Row title={TITLES[row().part]} meta={row().line ?? 'Off'}>
            <Show when={props.edits}>
              <Button
                onClick={() =>
                  sheet.open(ruleEdit(pipeline(), row().part, ahead))
                }
              >
                Change
              </Button>
            </Show>
          </Row>
        )}
      </For>
      <Sheet
        open={sheet.isOpen()}
        title={TITLES[sheet.draft()?.part ?? 'starts']}
        verb="Save"
        pending={actions.update.isPending}
        error={sheet.error(actions.update)}
        onClose={sheet.close}
        onDone={() => void save()}
      >
        <Show when={sheet.draft()}>
          {(edit) => (
            <Switch>
              <Match when={edit().part === 'starts'}>
                <Starts
                  edit={edit()}
                  events={sendsEvents(props.project)}
                  sheet={sheet}
                />
              </Match>
              <Match when={edit().part === 'approval'}>
                <Approval edit={edit()} sheet={sheet} />
              </Match>
              <Match when={edit().part === 'limits'}>
                <Limits edit={edit()} sheet={sheet} />
              </Match>
              <Match when={edit().part === 'sizes'}>
                <Sizes edit={edit()} sheet={sheet} pipeline={pipeline()} />
              </Match>
            </Switch>
          )}
        </Show>
      </Sheet>
    </Section>
  )
}

interface PartProps {
  edit: RuleEdit
  sheet: ReturnType<typeof useSheetDraft<RuleEdit>>
}

function Starts(props: PartProps & { events: boolean }) {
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
        options={[...TIMES]}
        onChange={(id) => {
          const every = TIMES.find((time) => time.id === id)?.id
          if (every) props.sheet.patch({ every })
        }}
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

function Approval(props: PartProps) {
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

function Limits(props: PartProps) {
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

function Sizes(props: PartProps & { pipeline: Pipeline }) {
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
