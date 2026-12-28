import { describe, expect, test } from 'bun:test'
import {
  installsLine,
  testersRow,
  latestLinkRow,
  openLinks,
  phoneOf,
  shareRow,
} from './sharing'

const NOW = 1_000_000

describe('a send to a group', () => {
  const share = {
    id: 's',
    group_name: 'QA',
    sent_at: NOW,
    recipients: [{ installed_at: 5 }, {}, { no_access: true }],
  }
  test('says who has it and who cannot', () => {
    expect(shareRow(share)).toMatchObject({
      title: 'QA',
      meta: '1 of 3 installed, 1 person cannot open this app',
      state: 'need',
    })
  })
  test('is done when everyone has it', () => {
    const row = shareRow({ ...share, recipients: [{ installed_at: 5 }] })
    expect(row).toMatchObject({ meta: '1 of 1 installed', state: 'ok' })
  })
  test('before anyone installs, says how many got it', () => {
    expect(shareRow({ ...share, recipients: [{}, {}] }).meta).toBe(
      'Sent to 2 people',
    )
  })
})

test('installs are counted, with the last one', () => {
  expect(installsLine([], NOW)).toBeUndefined()
  expect(
    installsLine(
      [{ installed_at: NOW - 60 }, { installed_at: NOW - 7200 }],
      NOW,
    ),
  ).toBe('2 installs, last 1m ago')
})

test('only links that still open are listed', () => {
  const link = { id: 'a', prefix: 'dl_1', expires_at: NOW + 7200 }
  const rows = openLinks(
    [
      link,
      { ...link, id: 'b', is_revoked: true },
      { ...link, id: 'c', expires_at: NOW - 1 },
      { ...link, id: 'd', single_use: true, is_used: true },
      { ...link, id: 'e', single_use: true, expires_at: NOW + 172_800 },
    ],
    NOW,
  )
  expect(rows.map((row) => row.id)).toEqual(['a', 'e'])
  expect(rows[0].meta).toBe('2h left, not opened yet')
  expect(rows[1].meta).toBe('2d left, works once, not opened yet')
})

test('a link to the newest build says what it opens and how often', () => {
  const link = { platform: 'ios', branch: null, use_count: 0 }
  expect(latestLinkRow(link, NOW)).toEqual({
    title: 'iOS, any branch',
    meta: 'Not opened yet',
  })
  expect(
    latestLinkRow({ ...link, use_count: 3, last_used_at: NOW - 60 }, NOW).meta,
  ).toBe('Opened 3 times, last 1m ago')
})

test('a phone is named by its browser, as far as it says', () => {
  expect(
    phoneOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Safari/6'),
  ).toEqual({ device: 'iPhone', os: 'iOS 18.1' })
  expect(phoneOf('Mozilla/5.0 (Linux; Android 15; Pixel 7a) Chrome')).toEqual({
    device: 'Pixel 7a',
    os: 'Android 15',
  })
  expect(phoneOf('Mozilla/5.0 (Linux; Android 10; K) Chrome')).toEqual({
    device: '',
    os: 'Android 10',
  })
  expect(phoneOf('Mozilla/5.0 (Macintosh)')).toEqual({ device: '', os: '' })
})

test('the testers row sums up every group and who installed', () => {
  expect(testersRow([], undefined)).toBeUndefined()
  expect(testersRow([], '2 installs')).toEqual({
    state: 'none',
    meta: '2 installs',
    sent: false,
  })
})
