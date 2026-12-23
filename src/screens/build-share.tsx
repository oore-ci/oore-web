// Getting a build to people: sending it to a tester group, and a link that
// installs one of its files.
import type { Artifact, Build } from '@oore/client/models'
import { createMemo, createSignal, For, Show } from 'solid-js'
import { installs } from '../data/installs'
import { links } from '../data/links'
import {
  installsLine,
  LASTS,
  openLinks,
  shareRow,
  USUAL_LAST,
} from '../data/sharing'
import {
  useFileLinks,
  useGroups,
  useSend,
  useShares,
} from '../data/sharing-actions'
import { nowSeconds, since } from '../data/time'
import {
  Button,
  Copy,
  Empty,
  Field,
  Row,
  Section,
  Sheet,
  useOverlays,
} from '../kit'
import { PhoneCode } from './phone-code'
import { useActionRunner, useSheetDraft } from './screen-helpers'

/** Who has the build, for the column beside it, and the sheet that sends it. */
export function useTesters(build: () => Build, may: () => boolean) {
  const overlays = useOverlays()
  const buildId = () => build().id
  const ready = createMemo(() => build().status === 'succeeded')
  const known = useShares(buildId, ready)
  const send = useSend(buildId)
  const sheet = useSheetDraft<{ group: string; message: string }>(send)
  const groups = useGroups(sheet.isOpen)
  const group = () =>
    groups()?.find((each) => each.id === sheet.draft()?.group) ?? groups()?.[0]
  const open = () => sheet.open({ group: '', message: '' })
  const done = async () => {
    const to = group()
    const draft = sheet.draft()
    if (!to || !draft) return
    await sheet.submit(
      () => send.mutate({ groupId: to.id, message: draft.message }),
      (share) =>
        overlays.notify(
          `Sent to ${share.group_name}, ${share.recipients.length} people`,
        ),
    )
  }
  const offers = () => ready() && may()
  const installed = () => installsLine(known.installs(), nowSeconds())

  return {
    offers,
    open,
    Beside: () => (
      <Show when={known.shares().length > 0 || installed() || offers()}>
        <Section
          title="Testers"
          action={offers() ? { verb: 'Send', onAct: open } : undefined}
        >
          <For each={known.shares()} keyed={(share) => share.id}>
            {(share) => {
              const row = createMemo(() => shareRow(share()))
              return (
                <Row
                  state={row().state}
                  title={row().title}
                  meta={row().meta}
                  when={since(row().at)}
                />
              )
            }}
          </For>
          <Show when={installed()} fallback={<Row title="No installs yet" />}>
            {(line) => <Row title={line()} />}
          </Show>
        </Section>
      </Show>
    ),
    Sheet: () => (
      <Sheet
        open={sheet.isOpen()}
        title={`Send build #${build().build_number}`}
        verb={group() ? `Send to ${group()?.members.length}` : 'Send'}
        pending={send.isPending}
        error={sheet.error(send, 'Could not send the build')}
        onClose={sheet.close}
        onDone={() => void done()}
      >
        <Show
          when={groups()?.length !== 0}
          fallback={
            <Empty
              title="No tester groups yet"
              action={{ verb: 'Add a group', href: links.testers() }}
            />
          }
        >
          <Field
            kind="select"
            label="Tester group"
            value={group()?.id ?? ''}
            options={(groups() ?? []).map((each) => ({
              id: each.id,
              title: `${each.name}, ${each.members.length}`,
            }))}
            onChange={sheet.field('group')}
          />
          <Field
            kind="long"
            label="What to test"
            value={sheet.draft()?.message ?? ''}
            onChange={sheet.field('message')}
          />
        </Show>
      </Sheet>
    ),
  }
}

/** A link that installs a file without signing in, and the ones that exist. */
export function ShareLink(props: {
  open: boolean
  build: Build
  files: Array<Artifact>
  onClose: () => void
}) {
  const runner = useActionRunner()
  const ready = createMemo(() =>
    props.files.filter((file) => installs(file, nowSeconds())),
  )
  const [picked, setPicked] = createSignal<string>()
  const [lasts, setLasts] = createSignal(USUAL_LAST)
  const [once, setOnce] = createSignal(false)
  const file = () => ready().find((each) => each.id === picked()) ?? ready()[0]
  const made = useFileLinks(
    () => file()?.id,
    () => props.open,
  )
  const address = () => (made.create.isSuccess ? made.create.data : undefined)
  const close = () => {
    made.create.reset()
    props.onClose()
  }
  const done = () => {
    if (address()) {
      close()
      return
    }
    const one = file()
    if (!one) return
    void runner.run(
      () =>
        made.create.mutate({ fileId: one.id, lasts: lasts(), once: once() }),
      { failed: 'Could not make the link' },
    )
  }
  const revoke = (id: string) =>
    runner.run(() => made.revoke.mutate(id), {
      done: 'The link is off',
      failed: 'Could not turn the link off',
    })
  const open = () => openLinks(made.links(), nowSeconds())
  return (
    <Sheet
      open={props.open}
      title={`Install link for #${props.build.build_number}`}
      verb={address() ? 'Done' : 'Make link'}
      pending={made.create.isPending}
      onClose={close}
      onDone={done}
    >
      <Show
        when={address()}
        fallback={
          <>
            <Show when={ready().length > 1}>
              <Field
                kind="select"
                label="File"
                value={file()?.id ?? ''}
                options={ready().map((each) => ({
                  id: each.id,
                  title: each.name,
                }))}
                onChange={setPicked}
              />
            </Show>
            <Field
              kind="select"
              label="Works for"
              value={lasts()}
              options={LASTS}
              onChange={setLasts}
            />
            <Field
              kind="toggle"
              label="Works once"
              value={once()}
              onChange={setOnce}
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
      <Show when={open().length > 0}>
        <Section title="Links that still work" count={open().length}>
          <For each={open()} keyed={(link) => link.id}>
            {(link) => (
              <Row title={link().title} meta={link().meta}>
                <Button
                  pending={made.revoke.isPending}
                  onClick={() => void revoke(link().id)}
                >
                  Turn off
                </Button>
              </Row>
            )}
          </For>
        </Section>
      </Show>
    </Sheet>
  )
}
