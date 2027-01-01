// What a pipeline with no file builds, a row in its setup. People who can
// edit the pipeline change its commands, its files and where it runs here.
import type { Pipeline } from '@oore/client/models'
import { For, Show } from 'solid-js'
import { usePipelineActions } from '../data/pipeline-actions'
import {
  type BuildEdit,
  buildChanges,
  buildEditOf,
  buildError,
} from '../data/pipeline-build'
import { platformName } from '../data/pipelines'
import { Button, Field, Icon, Row, Sheet, useOverlays } from '../kit'
import { useSheetDraft } from './screen-helpers'

export function PipelineBuilds(props: {
  pipeline: Pipeline
  /** What it builds, in a line. */
  line: string
  edits: boolean
}) {
  const overlays = useOverlays()
  const actions = usePipelineActions(() => props.pipeline.id)
  const sheet = useSheetDraft<BuildEdit>(actions.update)
  const open = () => sheet.open(buildEditOf(props.pipeline))
  const typed = (platform: string, command: string) => {
    const now = sheet.draft()
    if (!now) return
    sheet.patch({
      commands: now.commands.map((each) =>
        each.platform === platform ? { ...each, command } : each,
      ),
    })
  }
  const save = async () => {
    const now = sheet.draft()
    if (!now || sheet.stopped(buildError(props.pipeline, now))) return
    await sheet.submit(
      () => actions.update.mutate(buildChanges(props.pipeline, now)),
      () => overlays.notify(`${props.pipeline.name} saved`),
    )
  }

  return (
    <>
      <Row title="Builds" meta={props.line}>
        <Show when={props.edits}>
          <Button quiet label="Change what is built" onClick={open}>
            <Icon name="edit" />
          </Button>
        </Show>
      </Row>
      <Sheet
        open={sheet.isOpen()}
        title="Builds"
        verb="Save"
        pending={actions.update.isPending}
        error={sheet.error(actions.update)}
        onClose={sheet.close}
        onDone={() => void save()}
      >
        <Field
          kind="code"
          label="Flutter version"
          placeholder="stable"
          value={sheet.draft()?.flutter ?? ''}
          onChange={sheet.field('flutter')}
        />
        <Field
          kind="long"
          label="Commands before"
          value={sheet.draft()?.before ?? ''}
          onChange={sheet.field('before')}
        />
        <Show when={props.pipeline.execution_config.commands.build.length > 0}>
          <Field
            kind="long"
            label="Build commands"
            value={sheet.draft()?.build ?? ''}
            onChange={sheet.field('build')}
          />
        </Show>
        <Show when={!sheet.draft()?.build.trim()}>
          <For each={sheet.draft()?.commands} keyed={(each) => each.platform}>
            {(each) => (
              <Field
                kind="code"
                label={`${platformName(each().platform)} command`}
                value={each().command}
                onChange={(command) => typed(each().platform, command)}
              />
            )}
          </For>
        </Show>
        <Field
          kind="long"
          label="Commands after"
          value={sheet.draft()?.after ?? ''}
          onChange={sheet.field('after')}
        />
        <Field
          kind="code"
          label="Files"
          value={sheet.draft()?.files ?? ''}
          onChange={sheet.field('files')}
        />
        <Field
          kind="long"
          label="Variables"
          placeholder="FLAVOR=staging"
          value={sheet.draft()?.variables ?? ''}
          error={sheet.wrong('variables')}
          onChange={sheet.field('variables')}
        />
        <Field
          kind="number"
          label="Add to the build number"
          none="Nothing"
          value={sheet.draft()?.offset ?? 0}
          onChange={sheet.field('offset')}
        />
        <Field
          kind="code"
          label="Runner labels"
          placeholder="macos"
          value={sheet.draft()?.labels ?? ''}
          onChange={sheet.field('labels')}
        />
        <Field
          kind="toggle"
          label="Build in a fresh VM"
          value={sheet.draft()?.vm ?? false}
          onChange={sheet.field('vm')}
        />
      </Sheet>
    </>
  )
}
