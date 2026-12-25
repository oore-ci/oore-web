// The links that always open a pipeline's newest build, for a chat topic, a
// wiki page or a sticker on a test phone.
import type { BuildPlatform, Pipeline } from '@oore/client/models'
import { For, Show } from 'solid-js'
import { platformName } from '../data/pipelines'
import { latestLinkRow } from '../data/sharing'
import { useLatestLinks } from '../data/sharing-actions'
import { nowSeconds } from '../data/time'
import { Copy, Empty, Field, Menu, Row, Section, Sheet } from '../kit'
import { PhoneCode } from './phone-code'
import { useActionRunner, useSheetDraft } from './screen-helpers'

export function InstallLinks(props: { pipeline: Pipeline }) {
  const runner = useActionRunner()
  const latest = useLatestLinks(() => props.pipeline.id)
  const platforms = () => props.pipeline.execution_config.platforms
  const sheet = useSheetDraft<{ platform: BuildPlatform; branch: string }>(
    latest.create,
  )
  const open = () =>
    sheet.open({ platform: platforms()[0] ?? 'android', branch: '' })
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
      action={{ verb: 'New', says: 'New link', onAct: open }}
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
            <Row title={row().title} meta={row().meta}>
              <Menu
                label={`Actions for the ${row().title} link`}
                items={[
                  {
                    title: 'Delete link',
                    onAct: () => void remove(link().id, row().title),
                  },
                ]}
              />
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
