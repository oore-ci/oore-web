// The form for a notification channel: new, or one being changed. Only the
// fields its kind uses are asked for.
import type { NotificationChannel } from '@oore/client/models'
import { createEffect, createSignal, Show } from 'solid-js'
import { answer } from '../data/answer'
import { useChannelActions } from '../data/channel-actions'
import {
  channelError,
  channelKind,
  EVENTS,
  KINDS,
  SENDS,
  TLS,
  type ChannelEdit,
} from '../data/channels'
import { refusal } from '../data/refusal'
import { useEveryApp } from '../data/use-every-app'
import { Field, Sheet, useOverlays } from '../kit'

export function useChannelSheet() {
  /** It stays while the sheet closes, so the form does not change on the way. */
  const [edit, setEdit] = createSignal<ChannelEdit>()
  const [isOpen, setOpen] = createSignal(false)
  /** What the stored channel already holds, so its secrets say so. */
  const [stored, setStored] = createSignal<NotificationChannel>()
  return {
    edit,
    setEdit,
    stored,
    isOpen,
    close: () => setOpen(false),
    open: (next: ChannelEdit, before?: NotificationChannel) => {
      setStored(before)
      setEdit(next)
      setOpen(true)
    },
  }
}

export function ChannelSheet(props: {
  sheet: ReturnType<typeof useChannelSheet>
}) {
  const overlays = useOverlays()
  const actions = useChannelActions()
  const apps = useEveryApp()
  const edit = () => props.sheet.edit()
  const [stops, setStops] = createSignal<ReturnType<typeof channelError>>()
  const wrong = (key: keyof ChannelEdit) =>
    stops()?.[0] === key ? stops()?.[1] : undefined
  createEffect(
    () => props.sheet.isOpen(),
    (open) => {
      if (!open) return
      actions.save.reset()
      setStops(undefined)
    },
  )
  const change = (next: Partial<ChannelEdit>) => {
    setStops(undefined)
    props.sheet.setEdit((now) => (now ? { ...now, ...next } : now))
  }
  const close = () => {
    setStops(undefined)
    actions.save.reset()
    props.sheet.close()
  }
  const save = async () => {
    const now = edit()
    if (!now) return
    const found = channelError(now)
    setStops(found)
    if (found) return
    try {
      await actions.save.mutate(now)
      close()
      overlays.notify(`${now.name.trim()} ${now.id ? 'saved' : 'added'}`)
    } catch {
      // The sheet stays open and says so.
    }
  }
  const kind = () => edit()?.kind ?? 'slack'
  const posts = () => kind() !== 'email'

  return (
    <Sheet
      open={props.sheet.isOpen()}
      title={edit()?.id ? 'Edit channel' : 'Add channel'}
      verb="Save"
      pending={actions.save.isPending}
      error={
        actions.save.isError
          ? refusal(actions.save.error, 'Could not save the channel')
          : undefined
      }
      onClose={close}
      onDone={() => void save()}
    >
      <Show when={!edit()?.id}>
        <Field
          kind="select"
          label="Kind"
          value={kind()}
          options={KINDS}
          onChange={(next) => {
            const picked = channelKind(next)
            if (picked) change({ kind: picked })
          }}
        />
      </Show>
      <Field
        kind="text"
        label="Name"
        value={edit()?.name ?? ''}
        error={wrong('name')}
        onChange={(name) => change({ name })}
      />
      <Show when={posts()}>
        <Field
          kind="secret"
          label="URL"
          value={edit()?.url ?? ''}
          stored={props.sheet.stored()?.has_url}
          error={wrong('url')}
          onChange={(url) => change({ url })}
        />
      </Show>
      <Show when={kind() === 'webhook'}>
        <Field
          kind="secret"
          label="Signing secret"
          value={edit()?.secret ?? ''}
          stored={props.sheet.stored()?.has_secret}
          onChange={(secret) => change({ secret })}
        />
      </Show>
      <Show when={kind() === 'slack'}>
        <Field
          kind="secret"
          label="Bot token"
          value={edit()?.secret ?? ''}
          stored={props.sheet.stored()?.has_secret}
          onChange={(secret) => change({ secret })}
        />
        <Field
          kind="code"
          label="Release channel ID"
          value={edit()?.slackChannel ?? ''}
          onChange={(slackChannel) => change({ slackChannel })}
        />
      </Show>
      <Show when={kind() === 'email'}>
        <Field
          kind="text"
          label="SMTP host"
          like="url"
          value={edit()?.host ?? ''}
          error={wrong('host')}
          onChange={(host) => change({ host })}
        />
        <Field
          kind="number"
          label="Port"
          value={edit()?.port ?? 587}
          onChange={(port) => change({ port })}
        />
        <Field
          kind="select"
          label="Security"
          value={edit()?.tls ?? 'start_tls'}
          options={TLS}
          onChange={(next) => {
            const tls = TLS.find((each) => each.id === next)
            if (tls) change({ tls: tls.id })
          }}
        />
        <Field
          kind="text"
          label="Username"
          value={edit()?.username ?? ''}
          onChange={(username) => change({ username })}
        />
        <Field
          kind="secret"
          label="Password"
          value={edit()?.password ?? ''}
          stored={props.sheet.stored()?.has_smtp_config}
          onChange={(password) => change({ password })}
        />
        <Field
          kind="text"
          label="From"
          like="emails"
          value={edit()?.from ?? ''}
          error={wrong('from')}
          onChange={(from) => change({ from })}
        />
        <Field
          kind="text"
          label="To"
          like="emails"
          placeholder="a@team.dev, b@team.dev"
          value={edit()?.recipients ?? ''}
          error={wrong('recipients')}
          onChange={(recipients) => change({ recipients })}
        />
      </Show>
      <Field
        kind="select"
        label="App"
        value={edit()?.app ?? ''}
        options={[
          { id: '', title: 'Every app' },
          ...((apps.isSuccess ? answer(apps) : undefined)?.projects ?? []).map(
            (app) => ({
              id: app.id,
              title: app.name,
              app: true,
            }),
          ),
        ]}
        onChange={(app) => change({ app })}
      />
      <Field
        kind="select"
        label="Sends"
        value={edit()?.sends ?? 'all'}
        options={SENDS}
        onChange={(sends) => change({ sends })}
      />
      <Show when={edit()?.sends === 'some'}>
        <Field
          kind="checks"
          label="Events"
          value={edit()?.events ?? []}
          options={EVENTS}
          error={wrong('events')}
          onChange={(events) => change({ events })}
        />
      </Show>
    </Sheet>
  )
}
