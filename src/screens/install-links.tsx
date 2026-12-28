// The links that always open a pipeline's newest build, for a chat topic, a
// wiki page or a sticker on a test phone.
import type { BuildPlatform, Pipeline } from '@oore/client/models'
import { For, Show } from 'solid-js'
import { platformName } from '../data/pipelines'
import { latestLinkRow } from '../data/sharing'
import { useLatestLinks } from '../data/sharing-actions'
import { nowSeconds } from '../data/time'
import { Copy, Empty, Field, Menu, Row, Section, Sheet } from '../kit'
import { joinMeta } from '../data/words'
import { PhoneCode } from './phone-code'
import { useActionRunner, useSheetDraft } from './screen-helpers'

interface LinkEdit {
  pipeline: string
  platform: BuildPlatform
  branch: string
}

/** The links of an app's pipelines. */
export function InstallLinks(props: {
  pipelines: ReadonlyArray<Pipeline>
  /** May make and delete them, not only see them. */
  edits: boolean
}) {
  const runner = useActionRunner()
  const latest = useLatestLinks(() => props.pipelines.map(({ id }) => id))
  const named = (id: string | undefined) =>
    props.pipelines.find((pipeline) => pipeline.id === id)
  const platformsOf = (id: string | undefined) =>
    named(id)?.execution_config.platforms ?? []
  const platforms = () => platformsOf(sheet.draft()?.pipeline)
  const sheet = useSheetDraft<LinkEdit>(latest.create)
  const pick = (pipeline: string) => ({
    pipeline,
    platform: platformsOf(pipeline)[0] ?? 'android',
  })
  const open = () =>
    sheet.open({ ...pick(props.pipelines[0]?.id ?? ''), branch: '' })
  const made = () =>
    latest.create.isSuccess ? latest.create.data?.url : undefined
  const done = async () => {
    const draft = sheet.draft()
    if (!draft || made()) {
      sheet.close()
      return
    }
    // The sheet stays: the whole link is shown this once.
    await runner.run(() => latest.create.mutate(draft), {
      failed: 'Could not make the link',
    })
  }
  const remove = (linkId: string, title: string) =>
    runner.confirmAndRun(
      {
        title: `Delete the ${title} link?`,
        consequence: 'It stops working everywhere it was shared.',
        verb: 'Delete link',
      },
      () => latest.remove.mutate(linkId),
      { done: 'The link is off', failed: 'Could not delete the link' },
    )
  return (
    <Section
      title="Links to the newest build"
      count={latest.links().length || undefined}
      action={
        props.edits && props.pipelines.length > 0
          ? { verb: 'New link', icon: 'plus', onAct: open }
          : undefined
      }
    >
      <For
        each={latest.links()}
        keyed={(link) => link.id}
        fallback={
          <Show
            when={!latest.failed()}
            fallback={
              <Empty
                title="The links did not load"
                action={{ verb: 'Try again', onAct: latest.retry }}
              />
            }
          >
            <Show when={!latest.coming()}>
              <Empty title="No links yet" />
            </Show>
          </Show>
        }
      >
        {(link) => {
          const row = () => latestLinkRow(link(), nowSeconds())
          return (
            <Row
              title={row().title}
              meta={joinMeta(
                props.pipelines.length > 1 && named(link().pipeline_id)?.name,
                row().meta,
              )}
            >
              <Show when={props.edits}>
                <Menu
                  label={`Actions for the ${row().title} link`}
                  items={[
                    {
                      title: 'Delete link',
                      onAct: () => void remove(link().id, row().title),
                    },
                  ]}
                />
              </Show>
            </Row>
          )
        }}
      </For>
      <Sheet
        open={sheet.isOpen()}
        title="Link to the newest build"
        verb={made() ? 'Done' : 'Make link'}
        pending={latest.create.isPending}
        onClose={sheet.close}
        onDone={() => void done()}
      >
        <Show
          when={made()}
          fallback={
            <>
              <Show when={props.pipelines.length > 1}>
                <Field
                  kind="select"
                  label="Pipeline"
                  value={sheet.draft()?.pipeline ?? ''}
                  options={props.pipelines.map(({ id, name }) => ({
                    id,
                    title: name,
                  }))}
                  onChange={(next) => sheet.patch(pick(next))}
                />
              </Show>
              <Field
                kind="select"
                label="Platform"
                value={sheet.draft()?.platform ?? 'android'}
                options={platforms().map((platform) => ({
                  id: platform,
                  title: platformName(platform),
                }))}
                onChange={(next) => {
                  const platform = platforms().find((each) => each === next)
                  if (platform) sheet.patch({ platform })
                }}
              />
              <Field
                kind="code"
                label="Branch"
                placeholder="Any branch"
                value={sheet.draft()?.branch ?? ''}
                onChange={sheet.field('branch')}
              />
            </>
          }
        >
          {(link) => (
            <>
              <Row title={<Copy value={link()} label="Link" />} />
              <PhoneCode value={link()} label="Opens the link on a phone" />
            </>
          )}
        </Show>
      </Sheet>
    </Section>
  )
}
