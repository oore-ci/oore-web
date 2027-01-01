import { describe, expect, test } from 'bun:test'
import {
  channelError,
  createBody,
  deliveryLine,
  editChannel,
  eventsLine,
  newChannel,
  target,
  updateBody,
} from './channels'

describe('notification channels', () => {
  test('a row says which events', () => {
    expect(eventsLine({ events: [] })).toBe('All events')
    expect(eventsLine({ events: ['failed'] })).toBe('Build failed')
    expect(eventsLine({ events: ['failed', 'succeeded'] })).toBe('2 events')
  })

  test('where a channel posts', () => {
    expect(target({ url_host: 'hooks.slack.com' })).toBe('hooks.slack.com')
    expect(
      target({
        smtp_summary: { recipients: ['a@x.dev', 'b@x.dev', 'c@x.dev'] },
      }),
    ).toBe('3 addresses')
    expect(target({})).toBe(undefined)
  })

  test('what a new channel needs', () => {
    const slack = newChannel('slack')
    expect(channelError(slack)).toEqual(['name', 'Name the channel'])
    expect(channelError({ ...slack, name: 'Team' })).toEqual([
      'url',
      'Paste the URL',
    ])
    expect(
      channelError({ ...slack, name: 'Team', url: 'https://x', sends: 'some' }),
    ).toEqual(['events', 'Choose at least one event'])
    const email = { ...newChannel('email'), name: 'Mail', host: 'smtp.x' }
    expect(channelError(email)).toEqual([
      'from',
      'Type the address it comes from',
    ])
    expect(
      channelError({ ...email, from: 'ci@x.dev', recipients: 'a@x.dev' }),
    ).toBe(undefined)
  })

  test('a new webhook sends its URL, secret and chosen events', () => {
    expect(
      createBody({
        ...newChannel('webhook'),
        name: ' Hook ',
        url: 'https://x.dev/hook',
        secret: 's3',
        sends: 'some',
        events: ['failed'],
        app: 'p1',
      }),
    ).toEqual({
      channel_type: 'webhook',
      name: 'Hook',
      events: ['failed'],
      project_id: 'p1',
      url: 'https://x.dev/hook',
      secret: 's3',
      slack_channel_id: undefined,
    })
  })

  test('an edit keeps what was not typed again', () => {
    const edit = editChannel({
      id: 'c1',
      channel_type: 'email',
      name: 'Mail',
      events: ['failed'],
      project_id: 'p1',
      smtp_summary: {
        host: 'smtp.x',
        port: 465,
        username: 'ci',
        tls_mode: 'tls',
        from_address: 'ci@x.dev',
        recipients: ['a@x.dev', 'b@x.dev'],
      },
    })
    expect(channelError(edit)).toBe(undefined)
    expect(updateBody({ ...edit, app: '', sends: 'all' })).toEqual({
      name: 'Mail',
      events: [],
      project_id: '',
      smtp_config: {
        host: 'smtp.x',
        port: 465,
        username: 'ci',
        password: undefined,
        tls_mode: 'tls',
        from_address: 'ci@x.dev',
        recipients: ['a@x.dev', 'b@x.dev'],
      },
    })
    const slack = editChannel({
      id: 'c2',
      channel_type: 'slack',
      name: 'Team',
      events: [],
    })
    expect(channelError(slack)).toBe(undefined)
    expect(updateBody(slack).url).toBe(undefined)
  })

  test('people to mention are a line each, as stored and as typed', () => {
    const team = { identity: 'dana@team.dev', member_id: 'U0123ABCD' }
    const edit = editChannel({
      id: 'c3',
      channel_type: 'slack',
      name: 'Team',
      events: [],
      slack_mentions: [team],
    })
    expect(edit.mentions).toBe('dana@team.dev U0123ABCD')
    expect(
      updateBody({ ...edit, mentions: `${edit.mentions}\n\nkim: W42X` })
        .slack_mentions,
    ).toEqual([team, { identity: 'kim', member_id: 'W42X' }])
    expect(updateBody({ ...edit, mentions: ' ' }).slack_mentions).toEqual([])
    expect(channelError({ ...edit, mentions: '@dana' })?.[0]).toBe('mentions')
  })

  test('a delivery says when, and how many tries it took', () => {
    expect(deliveryLine({ created_at: 1000, attempt_count: 1 }, 8200)).toBe(
      '2h ago',
    )
    expect(deliveryLine({ created_at: 1000, attempt_count: 3 }, 8200)).toBe(
      '2h ago · 3 tries',
    )
  })
})
