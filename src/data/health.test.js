import { describe, expect, test } from 'bun:test'
import {
  daysLine,
  issuesOf,
  limitLine,
  oldNumbers,
  overLine,
  overNumbers,
  readCounted,
  readings,
  readSaid,
  underNumber,
  unmeasured,
  versionBeside,
  versionLines,
  vitalsOf,
} from './health'

const crash = { kind: 'crash_rate', unit: 'ratio', value: 0.0142, points: [] }
const app = {
  project_id: 'shop',
  store: 'google_play',
  app_identifier: 'com.shop',
  issues: [
    {
      kind: 'anr',
      cause: 'Input timed out',
      location: 'a',
      users: 3,
      reports: 9,
    },
    {
      kind: 'crash',
      cause: 'java.lang.OutOfMemoryError',
      location: 'b',
      users: 1,
      reports: 1200,
      last_reported_at: 940,
    },
    { kind: 'crash', cause: 'x', location: 'c', users: 40, reports: 41 },
  ],
  vitals: [
    {
      ...crash,
      threshold: 0.0109,
      points: [
        { label: '2026-12-01', value: 0.01 },
        { label: '2026-12-02', value: null },
        { label: '2026-12-03', value: 0.02 },
      ],
    },
    { kind: 'launch_time', unit: 'ms', value: 640, points: [] },
    { kind: 'hang_rate', unit: 's/hr', value: null, points: [] },
  ],
}

describe('what the stores measure', () => {
  test('is said with its limit, and what passed it', () => {
    expect(overLine(app)).toBe('over the crash limit')
    expect(overNumbers(app)).toBe('Crashes 1.42%, limit 1.09%')
  })

  test('is drawn on one scale, from nothing to twice the limit', () => {
    const [crashes, launch] = readings(app)
    expect(crashes.limitAt).toBe(0.5)
    expect(crashes.share).toBeCloseTo(0.65, 2)
    expect(crashes.range).toBe('Crashes from 1.00% to 2.00%')
    // Another app at the limit stands as high, whatever its own highest is.
    const [other] = readings({
      vitals: [
        {
          ...crash,
          threshold: 0.0109,
          points: [{ label: '2026-12-01', value: 0.0109 }],
        },
      ],
    })
    expect(other.marks[0].size).toBe(0.5)
    expect(launch.limitAt).toBeUndefined()
  })

  test('a single day is never good or bad, and a missing one is a gap', () => {
    const [{ marks }] = readings(app)
    expect(marks.map((mark) => mark.is)).toEqual(['plain', 'none', 'plain'])
    expect(marks[1].title).toBe('2 Dec: no data')
  })

  test('at the limit is over it, and close to it is said', () => {
    const at = (value) =>
      readings({ vitals: [{ ...crash, value, threshold: 0.0109 }] })[0]
    expect(at(0.0109).over).toBe(true)
    expect(limitLine(at(0.0109))).toBe('limit 1.09%')
    expect(at(0.01089).over).toBe(false)
    expect(limitLine(at(0.01089))).toBe('99% of limit')
    expect(limitLine(at(0.008))).toBeUndefined()
    expect(limitLine(readings({ vitals: [crash] })[0])).toBeUndefined()
  })

  test('the App Store names the version, and what the one before had', () => {
    const [launch] = readings({
      store: 'app_store',
      vitals: [
        {
          kind: 'launch_time',
          unit: 'ms',
          value: 640,
          points: [
            { label: '2.3.0', value: 700 },
            { label: '2.4.0', value: 640 },
            { label: '2.5.0', value: null },
          ],
        },
      ],
    })
    expect(launch.version).toBe('2.4.0')
    expect(launch.before).toEqual({ text: '700 ms', at: '2.3.0' })
  })

  test('says why there is no number, and how old one is', () => {
    expect(unmeasured({ refreshed_at: 5 })).toBe('Too few users')
    expect(unmeasured({ refreshed_at: null })).toBe('Not read yet')
    const old = { ...app, refreshed_at: 1000, error: 'refused' }
    expect(oldNumbers(old)).toMatch(/^Numbers from \d+ [A-Z]/)
    expect(oldNumbers({ ...old, error: null })).toBeUndefined()
    expect(oldNumbers({ ...old, vitals: [] })).toBeUndefined()
  })

  test('Check now claims no more than was read', () => {
    const read = (id, refreshed_at, error) => ({
      project_id: id,
      store: 'google_play',
      app_identifier: id,
      refreshed_at,
      error,
    })
    const before = [read('a', 10), read('b', 20), read('c', 30)]
    const after = [read('a', 9000), read('b', 20), read('c', 30)]
    expect(readSaid(before, after, [], 9001)).toBe('Read 1 of 3')
    expect(
      readSaid(
        before,
        [after[0], after[1], read('c', 30, 'Google Play refused')],
        ['also this'],
        9001,
      ),
    ).toBe('Read 1 of 3. Google Play refused')
    expect(readSaid(before, before, [], 9001)).toBe('Still reading the stores')
    // Read a moment before the press, so not read again.
    expect(readSaid(after, after, [], 9010)).toBe('Read 1 of 3')
  })

  test('issues come with the most people first', () => {
    const [first, second, third] = issuesOf([app], 1000)
    expect(first.people).toBe('40 people')
    expect(second.anr).toBe(true)
    expect(third).toMatchObject({
      cause: 'OutOfMemoryError',
      people: '1 person',
      reports: '1,200 reports',
      last: '1m ago',
    })
  })

  test('one app, in one store', () => {
    expect(vitalsOf([app], 'shop')).toHaveLength(1)
    expect(vitalsOf([app], 'shop', 'app_store')).toHaveLength(0)
    expect(vitalsOf([app], 'other')).toHaveLength(0)
  })
})

describe('what a newer daemon adds', () => {
  const rated = (over) => ({
    ...crash,
    value: 0.0043,
    threshold: 0.0109,
    previous: 0.0051,
    measured_through: '2026-12-21',
    ...over,
  })
  const under = (over) => underNumber(readings({ vitals: [rated(over)] })[0])

  test('one fact stands under a number, the limit before what it was', () => {
    expect(under({})).toBe('was 0.51%')
    expect(under({ value: 0.009 })).toBe('82% of limit')
    expect(under({ value: 0.0122, over_since: '2026-11-30' })).toBe(
      'since 30 Nov',
    )
    // Oore looks back 57 days, so it may have begun long before.
    expect(under({ value: 0.0122, over_since: '2026-10-26' })).toBe(
      'for over 8 weeks',
    )
    expect(under({ value: 0.0108, over_since: '2026-11-30' })).toBe(
      '99% of limit',
    )
  })

  test('nothing is said that an older daemon left out', () => {
    const [reading] = readings({ vitals: [{ ...crash, threshold: 0.0109 }] })
    expect(reading.was).toBeUndefined()
    expect(underNumber(reading)).toBe('limit 1.09%')
    expect(underNumber({ ...reading, used: 0.1, over: false })).toBeUndefined()
    expect(daysLine([{ ...app, vitals: [crash] }])).toBe('28 days')
    expect(versionLines(undefined)).toEqual([])
    expect(versionBeside(undefined, 145)).toBeUndefined()
    expect(issuesOf([app], 1000)[0].versions).toBeUndefined()
  })

  test('the days are named, also when two apps end on two of them', () => {
    const until = (measured_through, over) => ({
      ...app,
      vitals: [rated({ measured_through })],
      ...over,
    })
    const refused = until('2026-12-01', { error: 'refused' })
    expect(daysLine([until('2026-12-21'), refused])).toBe('28 days to 21 Dec')
    expect(daysLine([until('2026-12-21'), until('2026-12-20')])).toMatch(
      /^28 days to .*20.*21/,
    )
  })

  const versions = [
    {
      version_code: 140,
      version_name: '2.3.1',
      crash_rate: 0.0039,
      share: 0.7,
    },
    { version_code: 145, version_name: '2.5.0', share: 0.004 },
    {
      version_code: 141,
      version_name: '2.4.0',
      crash_rate: 0.0046,
      share: 0.2,
    },
    { version_code: 143, crash_rate: 0.02, share: 0.03 },
    { version_code: 90, crash_rate: 0.01, share: 0.002 },
  ]

  test('versions stand newest first, and few people make no verdict', () => {
    expect(
      versionLines(versions).map((line) => [
        line.title,
        line.people,
        line.crashes,
        line.typical,
        line.leads,
      ]),
    ).toEqual([
      ['2.5.0 (145)', 'Under 1%', undefined, false, true],
      ['Code 143', '3%', '2.00%', false, true],
      ['2.4.0 (141)', '20%', '0.46%', true, true],
      ['2.3.1 (140)', '70%', '0.39%', true, true],
      ['Code 90', 'Under 1%', '1.00%', false, false],
    ])
  })

  test('a version is compared with the one before it that people have', () => {
    const names = (code) =>
      versionBeside(versions, code)?.map((line) => line.name)
    expect(names(141)).toEqual(['2.4.0', '2.3.1'])
    // Past the 3% on 143, to what most people had.
    expect(names(144)).toBeUndefined()
    expect(names(143)).toEqual(['Code 143', '2.4.0'])
    // Too few older users still beat saying nothing.
    expect(names(140)).toEqual(['2.3.1', 'Code 90'])
    // Not when one of the two is not known.
    expect(names(145)).toBeUndefined()
    expect(names(90)).toBeUndefined()
    expect(names(null)).toBeUndefined()
  })

  test('a crash names its first and last version', () => {
    const range = (first_version, last_version) =>
      issuesOf(
        [
          {
            ...app,
            issues: [{ ...app.issues[0], first_version, last_version }],
          },
        ],
        0,
      )[0].versions
    const at = (version_code, version_name) => ({ version_code, version_name })
    expect(range(at(141, '2.4.0'), at(145, '2.5.0'))).toBe('2.4.0 to 2.5.0')
    expect(range(at(145, '2.5.0'), at(145, '2.5.0'))).toBe('2.5.0')
    expect(range(at(144, '2.5.0'), at(145, '2.5.0'))).toBe(
      '2.5.0 (144) to 2.5.0 (145)',
    )
    expect(range(at(97), at(145, '2.5.0'))).toBe('code 97 to 2.5.0')
    expect(range(undefined, at(145, '2.5.0'))).toBe('2.5.0')
  })

  test('Check now says what the daemon counted', () => {
    const count = (total, read, failed) => ({
      total,
      read,
      failed,
      waiting: total - read,
    })
    const refused = { ...app, error: 'Google Play refused' }
    expect(readCounted(count(120, 20, 0), [app], [])).toBe('Read 20 of 120')
    expect(readCounted(count(2, 2, 0), [app], [])).toBe('Stores read')
    expect(readCounted(count(2, 2, 0), [app], ['Apple said no'])).toBe(
      'Apple said no',
    )
    expect(readCounted(count(2, 2, 1), [app, refused], [])).toBe(
      'Read 2 of 2. Google Play refused',
    )
    // Which of the two was refused just now is not known.
    expect(readCounted(count(9, 9, 1), [refused, refused], [])).toBe(
      'Read 9 of 9, 1 not readable',
    )
    expect(readCounted(count(9, 0, 0), [app], [])).toBe(
      'Still reading the stores',
    )
  })
})
