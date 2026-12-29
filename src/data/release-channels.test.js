import { describe, expect, test } from 'bun:test'
import {
  channelsDrawing,
  crashFreeDrawing,
  healthFigures,
  versionRows,
} from './app-health'
import { latestVersions, rolloutText } from './release-channels'

const release = (store, track, version_name, version_code, more = {}) => ({
  id: `${store} ${track} ${version_code}`,
  store,
  track,
  version_name,
  version_code,
  state: 'complete',
  rollout_fraction: 1,
  created_at: 0,
  ...more,
})
const play = (...rest) => release('google_play', ...rest)
const apple = (...rest) => release('app_store', ...rest)
const version = (version_name, build, shares, more = {}) => ({
  version_name,
  build,
  shares,
  ...more,
})
const days = ['2026-12-23', '2026-12-24']
const android = {
  store: 'google_play',
  days,
  versions: [
    version('2.6.0', '160', [null, 0.01]),
    version('2.5.0', '150', [0.02, 0.04]),
    version('2.4.0', '141', [0.1, 0.2]),
    version('2.3.0', '130', [0.8, 0.7]),
    version('2.2.0', '120', [0.1, 0.08]),
  ],
}
const iphone = {
  store: 'app_store',
  days,
  versions: [
    version('2.4.0', '9', [0.5, 0.6]),
    version('2.3.0', '9', [0.5, 0.4]),
  ],
}
const LATEST = latestVersions([
  play('production', '2.3.0', 130),
  play('production', '2.4.0', 141, { state: 'rolling', rollout_fraction: 0.2 }),
  // The name is what someone typed in Play Console.
  play('beta', '150 (2.5.0)', 150),
  play('internal', '2.6.0', 160),
  play('qa-team', '2.7.0', 170, { state: 'paused', rollout_fraction: 0 }),
  apple('app_store', '2.4.0', 9),
  apple('app_store', '2.5.0', 1, { state: 'in_review', created_at: 9 }),
  apple('Friends', '2.4.0', 9),
])

describe('the newest version of each channel', () => {
  test('leaves out drafts and what is still in review', () => {
    expect(
      LATEST.map(({ store, release: r, channels }) => [
        store,
        r.version_code,
        channels,
      ]),
    ).toEqual([
      ['google_play', 141, ['Stable']],
      ['google_play', 150, ['Beta']],
      ['google_play', 160, ['Internal']],
      ['app_store', 9, ['Stable', 'Beta']],
    ])
    expect(rolloutText(LATEST[0].release)).toBe('20%')
  })

  test('has the channel’s colour, and the rest is one line', () => {
    const drawn = channelsDrawing([android, iphone], LATEST)
    const rounded = (points) =>
      points.map((point) => point && Number(point.toFixed(2)))
    expect(
      drawn.lines.map((line) => [
        line.of,
        line.version,
        line.on,
        rounded(line.points),
      ]),
    ).toEqual([
      ['Stable', '2.4.0', 'Android', [0.1, 0.2]],
      ['Beta', '2.5.0', 'Android', [0.02, 0.04]],
      ['Internal', '2.6.0', 'Android', [null, 0.01]],
      ['Stable', '2.4.0', 'iPhone', [0.5, 0.6]],
      ['Others', undefined, 'Android', [0.9, 0.78]],
      ['Others', undefined, 'iPhone', [0.5, 0.4]],
    ])
    expect(channelsDrawing([android], [])).toBeUndefined()
  })

  test('is what Adoption says, for everyone and not for testers', () => {
    const [adoption] = healthFigures([], [android, iphone], LATEST)
    expect(adoption).toMatchObject({
      value: '2.4.0',
      note: '20% Android · 60% iPhone',
    })
  })

  test('stands in the table before Crashlytics counts it', () => {
    const rows = versionRows(
      [],
      [{ ...android, versions: android.versions.slice(2) }],
      LATEST,
    )
    expect(rows.map((row) => [row.title, row.channel, row.share])).toEqual([
      ['150 (2.5.0)', 'Beta', undefined],
      ['2.6.0 (160)', 'Internal', undefined],
      ['2.4.0 (141)', 'Stable', '20%'],
      ['2.3.0 (130)', undefined, '70%'],
      ['2.2.0 (120)', undefined, '8%'],
    ])
  })
})

test('crash-free devices are drawn close up', () => {
  const crashes = (rates) => ({
    crash_free_users: rates[0],
    crash_free_days: rates,
    issues: [],
  })
  const counted = [
    { ...android, crashes: crashes([0.996, null]) },
    { ...iphone, crashes: crashes([0.998, 0.999]) },
  ]
  const drawn = crashFreeDrawing(counted)
  expect(drawn.least).toBeCloseTo(0.995)
  expect(drawn.lines.map((line) => line.points)).toEqual([
    [0.996, null],
    [0.998, 0.999],
  ])
  expect(healthFigures([], counted)[1]).toEqual({
    id: 'crash_free',
    title: 'Crash-free',
    value: '99.60%',
    note: 'Android · Crashlytics',
  })
})
