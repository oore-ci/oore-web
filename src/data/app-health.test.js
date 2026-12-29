import { describe, expect, test } from 'bun:test'
import {
  healthFigures,
  versionRows,
  versionsDrawing,
  versionsIn,
  vitalDrawing,
} from './app-health'

const version = (version_name, build, shares = [], more = {}) => ({
  version_name,
  build,
  shares,
  ...more,
})
const android = {
  store: 'google_play',
  days: ['2026-12-23', '2026-12-24'],
  versions: [
    version('2.5.0', '150', [null, 0.004]),
    version('2.4.0', '141', [0.2, 0.25]),
    version('2.3.0', '130', [0.7, 0.6]),
    version('2.2.0', '120', [0.08, 0.05]),
    version('2.1.0', '110', [0.02, null]),
    version('2.0.0', '100', [0.01, 0.01]),
  ],
}
const iphone = {
  store: 'app_store',
  days: ['2026-12-24', '2026-12-25'],
  versions: [
    version('2.4.0', '9', [0.1, 0.17]),
    version('2.2.0', '7', [0.9, 0.83]),
  ],
}
const toneOf = (drawing) =>
  Object.fromEntries(drawing.keys.map((key) => [key.name, key.tone]))

describe('versions of both stores', () => {
  test('share one graph, its days, and one colour a version', () => {
    const drawn = versionsDrawing([android, iphone])
    expect(drawn.days).toEqual(['23 Dec', '24 Dec', '25 Dec'])
    expect(toneOf(drawn)).toEqual({
      '2.4.0': 1,
      '2.2.0': 2,
      '2.3.0': 3,
      '2.1.0': 4,
      Others: undefined,
    })
    expect(
      drawn.lines.map((line) => [line.of, line.on, line.dashed, line.points]),
    ).toEqual([
      ['2.4.0', 'Android', false, [0.2, 0.25, null]],
      ['2.3.0', 'Android', false, [0.7, 0.6, null]],
      ['2.2.0', 'Android', false, [0.08, 0.05, null]],
      ['2.1.0', 'Android', false, [0.02, null, null]],
      ['Others', 'Android', false, [0.01, 0.01, null]],
      ['2.4.0', 'iPhone', true, [null, 0.1, 0.17]],
      ['2.2.0', 'iPhone', true, [null, 0.9, 0.83]],
    ])
  })

  test('keep their colours when one store is picked', () => {
    const every = [android, iphone]
    const drawn = versionsIn(versionsDrawing(every), every, 'app_store')
    expect(toneOf(drawn)).toEqual({
      '2.4.0': 1,
      '2.2.0': 2,
      Others: undefined,
    })
    expect(drawn.lines.map((line) => line.on)).toEqual([undefined, undefined])
  })

  test('lead with the version a page is about, build and all', () => {
    const own = version('2.4.0', '141', [0.2, 0.25])
    const drawn = versionsDrawing(
      [
        {
          ...android,
          versions: [version('2.4.0', '142', [null, 0.05]), own],
        },
      ],
      own,
    )
    expect(toneOf(drawn)).toMatchObject({ '2.4.0 (141)': 1, '2.4.0 (142)': 2 })
    expect(versionsDrawing([{ ...android, versions: [] }])).toBeUndefined()
  })

  test('are one list, newest first, each with its phone', () => {
    const rows = versionRows([], [android, iphone])
    expect(
      rows.slice(0, 4).map((row) => [row.title, row.phone, row.share]),
    ).toEqual([
      ['2.5.0 (150)', 'Android', 'Under 1%'],
      ['2.4.0 (141)', 'Android', '25%'],
      ['2.4.0 (9)', 'iPhone', '17%'],
      ['2.3.0 (130)', 'Android', '60%'],
    ])
  })
})

describe('what the stores measured', () => {
  const app = (store, vitals, more = {}) => ({
    store,
    app_identifier: `com.acme.${store}`,
    vitals,
    versions: [],
    issues: [],
    ...more,
  })
  const crashes = (value, points = []) => ({
    kind: 'crash_rate',
    value,
    unit: 'ratio',
    threshold: 0.0109,
    previous: 0.02,
    points,
  })

  test('is one number a measure, the worst of its apps', () => {
    const figures = healthFigures(
      [
        app('google_play', [crashes(0.004)]),
        app('google_play', [crashes(0.0122)]),
      ],
      [android, iphone],
    )
    expect(figures).toEqual([
      {
        id: 'versions',
        title: 'Adoption',
        value: '2.4.0',
        note: '25% Android · 17% iPhone',
      },
      {
        id: 'crash_rate',
        title: 'Crashes',
        value: '1.22%',
        note: 'Android · over 1.09%',
        over: true,
      },
    ])
  })

  test('is drawn by day, a gap where nothing was measured', () => {
    const points = [
      { label: '2026-12-01', value: 0.004 },
      { label: '2026-12-02', value: null },
    ]
    const drawn = vitalDrawing(
      [app('google_play', [crashes(0.004, points)])],
      'crash_rate',
    )
    expect(drawn.lines[0].points).toEqual([0.004, null])
    expect(drawn.limit).toBe(0.0109)
    expect(drawn.say(0.0109)).toBe('1.09%')
    expect(vitalDrawing([app('app_store', [])], 'crash_rate')).toBeUndefined()
  })

  test('says how a version does where Crashlytics does not count', () => {
    const rows = versionRows(
      [
        app('google_play', [], {
          versions: [
            {
              version_code: 88,
              version_name: '1.8.1',
              crash_rate: 0.0131,
              anr_rate: 0.002,
              share: 0.09,
            },
          ],
        }),
      ],
      [],
    )
    expect(rows).toMatchObject([
      { title: '1.8.1 (88)', crashFree: '98.69%', anrs: '0.20%', share: '9%' },
    ])
  })
})
