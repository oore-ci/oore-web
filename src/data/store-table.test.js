import { describe, expect, test } from 'bun:test'
import {
  byMeasure,
  cellOf,
  measuresIn,
  MEASURES,
  phoneLines,
  rowsShown,
  storeRows,
  storesLine,
} from './store-table'

const NOW = 1_000_000
const rate = (kind, value, threshold) => ({
  kind,
  unit: 'ratio',
  value,
  threshold,
  points: [],
})
const play = (name, crashes, freezes, over) => ({
  project_id: name,
  project_name: name,
  store: 'google_play',
  app_identifier: `com.${name}`,
  vitals:
    crashes === undefined
      ? []
      : [
          rate('crash_rate', crashes, 0.0109),
          rate('anr_rate', freezes, 0.0047),
        ],
  issues: [],
  refreshed_at: NOW - 60,
  ...over,
})
const iphone = (name, launch, over) => ({
  ...play(name),
  store: 'app_store',
  vitals: launch
    ? [
        {
          kind: 'launch_time',
          unit: 'ms',
          value: launch,
          points: [{ label: '2.4.0', value: launch }],
        },
      ]
    : [],
  ...over,
})
const REFUSED = { error: 'Google Play refused', refreshed_at: null }
const [CRASHES, ANRS, HANGS, LAUNCH] = MEASURES
const names = (rows) => rows.map((row) => row.name)

describe('every app in the stores', () => {
  test('is one row an app, what needs someone first', () => {
    const rows = storeRows(
      [
        play('few'),
        play('calm', 0.001, 0.001),
        play('busier', 0.005, 0.001),
        play('near', 0.001, 0.0037),
        play('shut', undefined, undefined, REFUSED),
        play('at', 0.0109, 0.001),
        iphone('at', 500),
        play('worst', 0.001, 0.009),
      ],
      NOW,
    )
    expect(names(rows)).toEqual([
      'worst',
      'at',
      'shut',
      'near',
      'busier',
      'calm',
      'few',
    ])
    expect(names(rowsShown(rows, 'over'))).toEqual(['worst', 'at'])
    expect(names(rowsShown(rows, 'unreadable'))).toEqual(['shut'])
  })

  test('two packages of one app are two rows, each with its own twin', () => {
    const rows = storeRows(
      [
        play('shop', 0.002, 0.001, { app_identifier: 'com.shop' }),
        play('shop', 0.001, 0.001, { app_identifier: 'com.shop.lite' }),
        iphone('shop', 700, { app_identifier: 'com.shop.Lite' }),
      ],
      NOW,
    )
    expect(rows.map((row) => row.packages)).toEqual([
      'com.shop',
      'com.shop.lite',
    ])
    expect(rows.map((row) => row.apple !== undefined)).toEqual([false, true])
    // One in each store is one app, whatever the stores call it.
    const [one, ...others] = storeRows(
      [
        play('shop', 0.002, 0.001),
        iphone('shop', 700, { app_identifier: 'dev.shop.ios' }),
      ],
      NOW,
    )
    expect(others).toHaveLength(0)
    expect(one.packages).toBeUndefined()
  })

  test('a measure without a number in any row has no column', () => {
    const only = (...apps) => measuresIn(storeRows(apps, NOW))
    expect(only(play('a', 0.001, 0.001))).toEqual([CRASHES, ANRS])
    expect(only(play('a', 0.001, 0.001), iphone('a', 700))).toEqual([
      CRASHES,
      ANRS,
      LAUNCH,
    ])
    // A store that gave no number at all still says why, once.
    expect(only(play('a', undefined, undefined, REFUSED))).toEqual([CRASHES])
    expect(only(iphone('a'))).toEqual([HANGS])
  })

  test('a cell tells a refusal, too few users and never read apart', () => {
    const shown = [CRASHES, ANRS, LAUNCH]
    const cells = (...apps) => {
      const [row] = storeRows(apps, NOW)
      return shown.map((measure) => cellOf(row, measure, shown))
    }
    expect(cells(play('a'))).toEqual([
      { is: 'words', text: 'Too few users' },
      { is: 'words', text: 'Too few users' },
      { is: 'words', text: '–' },
    ])
    const [unread] = cells(play('a', undefined, 0, { refreshed_at: null }))
    expect(unread).toEqual({ is: 'words', text: 'Not read yet' })
    expect(cells(play('a', undefined, 0, REFUSED))).toEqual([
      { is: 'refused', why: 'Google Play refused', across: true },
      { is: 'words', text: '' },
      { is: 'words', text: '–' },
    ])
    // Numbers from before the refusal stay, with how old they are.
    const [crashes, freezes] = cells(
      play('a', 0.02, 0.001, { ...REFUSED, refreshed_at: 1000 }),
    )
    expect(crashes).toMatchObject({ is: 'number', refused: true })
    expect(crashes.sub).toStartWith('Numbers from ')
    expect(crashes.drawn).toBeUndefined()
    expect(freezes).toMatchObject({ is: 'number', refused: false })
    expect(cells(iphone('a', 700))[2]).toMatchObject({ sub: '2.4.0' })
  })

  test('sorts by a measure with the highest first', () => {
    const rows = storeRows(
      [play('a', 0.001, 0.004), play('b', 0.003, 0.001), play('c')],
      NOW,
    )
    expect(names(rows.toSorted(byMeasure(ANRS)))).toEqual(['a', 'b', 'c'])
    expect(names(rows.toSorted(byMeasure(CRASHES)))).toEqual(['b', 'a', 'c'])
  })

  test('on a phone is a line for each store', () => {
    const lines = (...apps) =>
      phoneLines(storeRows(apps, NOW)[0]).map((line) =>
        line.map((part) => (part.bad ? `!${part.text}` : part.text)),
      )
    expect(lines(play('a', 0.02, 0.001), iphone('a', 640))).toEqual([
      ['!Crashes 2.00%', 'ANRs 0.10%'],
      ['Launch 640 ms'],
    ])
    expect(lines(play('a', undefined, 0, REFUSED), iphone('a'))).toEqual([
      ['Android is not readable'],
      ['iPhone: too few users'],
    ])
  })

  test('adds up to a line, with the oldest read', () => {
    const line = (...apps) => storesLine(apps, storeRows(apps, NOW), NOW)
    expect(
      line(
        play('a', 0.02, 0.001),
        play('b', 0.001, 0.001, { refreshed_at: NOW - 7200 }),
        play('c', 0.001, 0.001, { error: 'refused', refreshed_at: 1000 }),
      ),
    ).toBe('1 over a limit · 1 not readable · Read 2h ago')
    expect(line(play('a', undefined, 0, { refreshed_at: null }))).toBe(
      undefined,
    )
  })
})
