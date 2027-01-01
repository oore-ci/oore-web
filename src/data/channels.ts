// Notification channels: where Oore posts what happened, and for which
// events.
import type {
  CreateNotificationChannelRequest,
  NotificationChannel,
  NotificationChannelType,
  NotificationDelivery,
  SlackMention,
  SmtpTlsMode,
  UpdateNotificationChannelRequest,
} from '@oore/client/models'
import { ago } from './time'
import type { Wrong } from './wrong'
import { wordsIn } from './words'

export const KINDS: Array<{ id: NotificationChannelType; title: string }> = [
  { id: 'slack', title: 'Slack' },
  { id: 'mattermost', title: 'Mattermost' },
  { id: 'webhook', title: 'Webhook' },
  { id: 'email', title: 'Email' },
]

export function kindTitle(kind: NotificationChannelType): string {
  return KINDS.find((each) => each.id === kind)?.title ?? kind
}

export const TLS: Array<{ id: SmtpTlsMode; title: string }> = [
  { id: 'start_tls', title: 'STARTTLS' },
  { id: 'tls', title: 'TLS' },
  { id: 'none', title: 'None' },
]

export const EVENTS = [
  { id: 'build_approval_needed', title: 'Build approval needed' },
  { id: 'succeeded', title: 'Build succeeded' },
  { id: 'failed', title: 'Build failed' },
  { id: 'canceled', title: 'Build canceled' },
  { id: 'timed_out', title: 'Build timed out' },
  { id: 'release_uploaded', title: 'Release uploaded' },
  { id: 'release_blocked', title: 'Release blocked' },
  { id: 'release_submitted', title: 'Submitted for review' },
  { id: 'release_approved', title: 'Approved in review' },
  { id: 'release_rejected', title: 'Rejected in review' },
  { id: 'release_live', title: 'Release live' },
  { id: 'release_approval_needed', title: 'Release approval needed' },
  { id: 'promotion_requested', title: 'Promotion approval needed' },
  { id: 'promotion_approved', title: 'Promotion approved' },
  { id: 'promotion_rejected', title: 'Promotion rejected' },
  { id: 'rollout_step_raised', title: 'Rollout increased' },
  { id: 'rollout_halted', title: 'Rollout halted' },
  { id: 'rollout_completed', title: 'Rollout complete' },
  { id: 'release_failed', title: 'Release failed' },
  { id: 'qa_feedback', title: 'Tester feedback' },
  { id: 'signing_expiring', title: 'Signing expiring' },
  { id: 'approval_requested', title: 'Agent waiting for approval' },
  { id: 'runner_offline', title: 'Runner offline' },
]

export function eventTitle(id: string): string {
  return EVENTS.find((each) => each.id === id)?.title ?? id.replaceAll('_', ' ')
}

/** Whether a channel gets everything or only what was picked. */
export const SENDS = [
  { id: 'all', title: 'All events' },
  { id: 'some', title: 'Chosen events' },
]

/** "Every event", "Build failed", "4 events". */
export function eventsLine(channel: Pick<NotificationChannel, 'events'>) {
  const count = channel.events.length
  if (count === 0) return 'All events'
  return count === 1 ? eventTitle(channel.events[0]) : `${count} events`
}

/** Where a channel posts: the host of its URL, or who gets the email. */
export function target(
  channel: Pick<NotificationChannel, 'smtp_summary' | 'url_host'>,
): string | undefined {
  const to = channel.smtp_summary?.recipients ?? []
  if (to.length > 0) {
    return to.length === 1 ? to[0] : `${to.length} addresses`
  }
  return channel.url_host ?? undefined
}

/** The form for a channel. Secrets start empty and are sent only if typed. */
export interface ChannelEdit {
  /** The channel being changed; absent for a new one. */
  id?: string
  kind: NotificationChannelType
  name: string
  /** An app's id, or '' for every app. */
  app: string
  sends: string
  events: Array<string>
  url: string
  /** A webhook's signing secret, or Slack's bot token. */
  secret: string
  slackChannel: string
  /** Who to mention: a person and a Slack member ID on each line. */
  mentions: string
  host: string
  port: number
  username: string
  password: string
  tls: SmtpTlsMode
  from: string
  /** Addresses separated by commas. */
  recipients: string
}

export function newChannel(kind: NotificationChannelType): ChannelEdit {
  return {
    kind,
    name: '',
    app: '',
    sends: 'all',
    events: [],
    url: '',
    secret: '',
    slackChannel: '',
    mentions: '',
    host: '',
    port: 587,
    username: '',
    password: '',
    tls: 'start_tls',
    from: '',
    recipients: '',
  }
}

export function editChannel(channel: NotificationChannel): ChannelEdit {
  const smtp = channel.smtp_summary
  return {
    ...newChannel(channel.channel_type),
    id: channel.id,
    name: channel.name,
    app: channel.project_id ?? '',
    sends: channel.events.length > 0 ? 'some' : 'all',
    events: channel.events,
    slackChannel: channel.slack_channel_id ?? '',
    mentions: (channel.slack_mentions ?? [])
      .map((each) => `${each.identity} ${each.member_id}`)
      .join('\n'),
    host: smtp?.host ?? '',
    port: smtp?.port ?? 587,
    username: smtp?.username ?? '',
    tls: smtp?.tls_mode ?? 'start_tls',
    from: smtp?.from_address ?? '',
    recipients: (smtp?.recipients ?? []).join(', '),
  }
}

const MENTION = /^([^\s:=,]+)[\s:=,]+([UW][A-Z0-9]+)$/

/** The people to mention as typed, or nothing when a line cannot be read. */
export function mentionsOf(typed: string): Array<SlackMention> | undefined {
  const lines = typed
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  const read = lines.flatMap((line) => {
    const [, identity, member_id] = MENTION.exec(line) ?? []
    return identity && member_id ? [{ identity, member_id }] : []
  })
  return read.length === lines.length ? read : undefined
}

/** What stops a channel from being saved, or nothing. */
export function channelError(
  edit: ChannelEdit,
): Wrong<ChannelEdit> | undefined {
  if (edit.name.trim() === '') return ['name', 'Name the channel']
  if (edit.sends === 'some' && edit.events.length === 0) {
    return ['events', 'Choose at least one event']
  }
  if (edit.kind === 'email') {
    if (edit.host.trim() === '') return ['host', 'Type the SMTP host']
    if (edit.from.trim() === '')
      return ['from', 'Type the address it comes from']
    if (wordsIn(edit.recipients).length === 0)
      return ['recipients', 'Type who gets it']
    return undefined
  }
  if (edit.kind === 'slack' && !mentionsOf(edit.mentions)) {
    return ['mentions', 'Use a line each, such as dana@team.dev U0123ABCD']
  }
  // A stored URL stays unless a new one is typed.
  const url = edit.url.trim()
  if (url === '') return edit.id ? undefined : ['url', 'Paste the URL']
  return URL.canParse(url) && /^https?:/i.test(url)
    ? undefined
    : ['url', 'Start it with https://']
}

function chosen(edit: ChannelEdit): Array<string> {
  return edit.sends === 'all' ? [] : edit.events
}

const smtpOf = (edit: ChannelEdit) => ({
  host: edit.host.trim(),
  port: edit.port,
  username: edit.username.trim(),
  tls_mode: edit.tls,
  from_address: edit.from.trim(),
  recipients: wordsIn(edit.recipients),
})

export function createBody(
  edit: ChannelEdit,
): CreateNotificationChannelRequest {
  const body: CreateNotificationChannelRequest = {
    channel_type: edit.kind,
    name: edit.name.trim(),
    events: chosen(edit),
    project_id: edit.app || undefined,
  }
  if (edit.kind === 'email') {
    return {
      ...body,
      smtp_config: { ...smtpOf(edit), password: edit.password },
    }
  }
  return {
    ...body,
    url: edit.url.trim(),
    secret: edit.kind === 'mattermost' ? undefined : edit.secret || undefined,
    slack_channel_id:
      edit.kind === 'slack' ? edit.slackChannel.trim() || undefined : undefined,
    slack_mentions:
      edit.kind === 'slack' ? mentionsOf(edit.mentions) : undefined,
  }
}

export function updateBody(
  edit: ChannelEdit,
): UpdateNotificationChannelRequest {
  const body: UpdateNotificationChannelRequest = {
    name: edit.name.trim(),
    events: chosen(edit),
    // An empty string makes the channel cover every app again.
    project_id: edit.app,
  }
  if (edit.kind === 'email') {
    return {
      ...body,
      // The password is sent only when a new one was typed.
      smtp_config: { ...smtpOf(edit), password: edit.password || undefined },
    }
  }
  return {
    ...body,
    url: edit.url.trim() || undefined,
    secret: edit.secret || undefined,
    slack_channel_id:
      edit.kind === 'slack' ? edit.slackChannel.trim() : undefined,
    slack_mentions:
      edit.kind === 'slack' ? mentionsOf(edit.mentions) : undefined,
  }
}

export function deliveryState(delivery: Pick<NotificationDelivery, 'status'>) {
  if (delivery.status === 'failed') return 'bad' as const
  return delivery.status === 'pending' ? ('wait' as const) : ('ok' as const)
}

/** "2h ago", or "2h ago · 3 tries" once it took more than one. */
export function deliveryLine(
  delivery: Pick<NotificationDelivery, 'attempt_count' | 'created_at'>,
  nowSeconds: number,
): string {
  const when = ago(nowSeconds - delivery.created_at)
  return delivery.attempt_count > 1
    ? `${when} · ${delivery.attempt_count} tries`
    : when
}
