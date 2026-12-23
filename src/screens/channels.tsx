// Notification channels: where Oore posts what happened.
import type { NotificationChannel } from '@oore/client/models'
import {
  listNotificationChannelsOptions,
  listProjectsOptions,
} from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { Show } from 'solid-js'
import { answer } from '../data/answer'
import { optional, scoped } from '../data/cache'
import { eventTitle, kindTitle, newChannel } from '../data/channels'
import { client } from '../data/client'
import { links } from '../data/links'
import { since } from '../data/time'
import { Badge, Chip, Empty, Lines, Page, Table, type Column } from '../kit'
import { ChannelSheet, useChannelSheet } from './channel-sheet'

export default function Channels() {
  const sheet = useChannelSheet()
  const listed = useQuery(() =>
    scoped(
      listNotificationChannelsOptions({
        client: client(),
        query: { limit: 100, sort: 'name', direction: 'asc' },
      }),
    ),
  )
  const apps = useQuery(() =>
    optional(listProjectsOptions({ client: client(), query: { limit: 100 } })),
  )
  const appName = (id: string | null | undefined) =>
    answer(apps)?.projects.find((app) => app.id === id)?.name
  const channels = () => listed.data?.channels ?? []
  const columns: [
    Column<NotificationChannel>,
    ...Array<Column<NotificationChannel>>,
  ] = [
    {
      title: 'Channel',
      cell: (channel) => (
        <Lines sub={appName(channel.project_id)}>{channel.name}</Lines>
      ),
      sort: (a, b) => a.name.localeCompare(b.name),
    },
    {
      title: 'Type',
      cell: (channel) => <Chip>{kindTitle(channel.channel_type)}</Chip>,
    },
    {
      title: 'Status',
      keep: true,
      cell: (channel) =>
        channel.enabled ? (
          <Badge is="ok" text="Enabled" />
        ) : (
          <Badge is="wait" text="Off" />
        ),
    },
    {
      title: 'Events',
      grow: 2,
      cell: (channel) =>
        channel.events.map(eventTitle).join(', ') || 'Every event',
    },
    {
      title: 'Updated',
      cell: (channel) => since(channel.updated_at),
      sort: (a, b) => a.updated_at - b.updated_at,
    },
  ]

  return (
    <Page
      title="Notifications"
      action={{
        verb: 'Add channel',
        icon: 'plus',
        onAct: () => sheet.open(newChannel('slack')),
      }}
    >
      <Show
        when={channels().length > 0}
        fallback={<Empty title="No channels yet" />}
      >
        <Table
          label="Channels"
          columns={columns}
          items={channels()}
          id={(channel) => channel.id}
          href={(channel) => links.channel(channel.id)}
          find={{
            label: 'Search channels',
            text: (channel) =>
              `${channel.name} ${kindTitle(channel.channel_type)}`,
          }}
          total={channels().length}
        />
      </Show>
      <ChannelSheet sheet={sheet} />
    </Page>
  )
}
