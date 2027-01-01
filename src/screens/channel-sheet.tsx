// The form for a notification channel: new, or one being changed. Only the
// fields its kind uses are asked for.
import type { NotificationChannel } from '@oore/client/models'
import { createSignal, Show } from 'solid-js'
import { useChannelActions } from '../data/channel-actions'
import {
  channelError,
  EVENTS,
  KINDS,
  SENDS,
  TLS,
  type ChannelEdit,
} from '../data/channels'
import { useAppList } from '../data/use-every-app'
import { Field, Sheet, useOverlays } from '../kit'
import { useSheetDraft } from './screen-helpers'

export function useChannelSheet() {
  const actions = useChannelActions()
  const sheet = useSheetDraft<ChannelEdit>(actions.save)
  /** What the stored channel already holds, so its secrets say so. */
  const [stored, setStored] = createSignal<NotificationChannel>()
  return {
    ...sheet,
    save: actions.save,
    stored,
    open: (next: ChannelEdit, before?: NotificationChannel) => {
      setStored(before)
      sheet.open(next)
    },
  }
}

export function ChannelSheet(props: {
  sheet: ReturnType<typeof useChannelSheet>
}) {
  const overlays = useOverlays()
  const apps = useAppList()
  const { draft: edit, field, save: saving, wrong } = props.sheet
  const save = async () => {
    const now = edit()
    if (!now || props.sheet.stopped(channelError(now))) return
    await props.sheet.submit(
      () => saving.mutate(now),
      () => overlays.notify(`${now.name.trim()} ${now.id ? 'saved' : 'added'}`),
    )
  }
  const kind = () => edit()?.kind ?? 'slack'
  const posts = () => kind() !== 'email'

  return (
    <Sheet
      open={props.sheet.isOpen()}
      title={edit()?.id ? 'Edit channel' : 'Add channel'}
      verb="Save"
      pending={saving.isPending}
      error={props.sheet.error(saving, 'Could not save the channel')}
      onClose={props.sheet.close}
      onDone={() => void save()}
    >
      <Show when={!edit()?.id}>
        <Field
          kind="select"
          label="Type"
          value={kind()}
          options={KINDS}
          onChange={field('kind')}
        />
      </Show>
      <Field
        kind="text"
        label="Name"
        value={edit()?.name ?? ''}
        error={wrong('name')}
        onChange={field('name')}
      />
      <Show when={posts()}>
        <Field
          kind="secret"
          label="URL"
          value={edit()?.url ?? ''}
          stored={props.sheet.stored()?.has_url}
          error={wrong('url')}
          onChange={field('url')}
        />
      </Show>
      <Show when={kind() === 'webhook'}>
        <Field
          kind="secret"
          label="Signing secret"
          value={edit()?.secret ?? ''}
          stored={props.sheet.stored()?.has_secret}
          onChange={field('secret')}
        />
      </Show>
      <Show when={kind() === 'slack'}>
        <Field
          kind="secret"
          label="Bot token"
          value={edit()?.secret ?? ''}
          stored={props.sheet.stored()?.has_secret}
          onChange={field('secret')}
        />
        <Field
          kind="code"
          label="Release channel ID"
          value={edit()?.slackChannel ?? ''}
          onChange={field('slackChannel')}
        />
        <Field
          kind="long"
          label="Mentions"
          placeholder="dana@team.dev U0123ABCD"
          value={edit()?.mentions ?? ''}
          error={wrong('mentions')}
          onChange={field('mentions')}
        />
      </Show>
      <Show when={kind() === 'email'}>
        <Field
          kind="text"
          label="SMTP host"
          like="url"
          value={edit()?.host ?? ''}
          error={wrong('host')}
          onChange={field('host')}
        />
        <Field
          kind="number"
          label="Port"
          value={edit()?.port ?? 587}
          onChange={field('port')}
        />
        <Field
          kind="select"
          label="Security"
          value={edit()?.tls ?? 'start_tls'}
          options={TLS}
          onChange={field('tls')}
        />
        <Field
          kind="text"
          label="Username"
          value={edit()?.username ?? ''}
          onChange={field('username')}
        />
        <Field
          kind="secret"
          label="Password"
          value={edit()?.password ?? ''}
          stored={props.sheet.stored()?.has_smtp_config}
          onChange={field('password')}
        />
        <Field
          kind="text"
          label="From"
          like="emails"
          value={edit()?.from ?? ''}
          error={wrong('from')}
          onChange={field('from')}
        />
        <Field
          kind="text"
          label="To"
          like="emails"
          placeholder="a@team.dev, b@team.dev"
          value={edit()?.recipients ?? ''}
          error={wrong('recipients')}
          onChange={field('recipients')}
        />
      </Show>
      <Field
        kind="select"
        label="App"
        value={edit()?.app ?? ''}
        options={[
          { id: '', title: 'All apps' },
          ...apps().map((app) => ({ id: app.id, title: app.name, app: true })),
        ]}
        onChange={field('app')}
      />
      <Field
        kind="select"
        label="Events"
        value={edit()?.sends ?? 'all'}
        options={SENDS}
        onChange={field('sends')}
      />
      <Show when={edit()?.sends === 'some'}>
        <Field
          kind="checks"
          label="Events"
          value={edit()?.events ?? []}
          options={EVENTS}
          error={wrong('events')}
          onChange={field('events')}
        />
      </Show>
    </Sheet>
  )
}
