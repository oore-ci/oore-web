import { describe, expect, test } from 'bun:test'
import {
  issuesOf,
  limitLine,
  oldNumbers,
  overLine,
  overNumbers,
  readings,
  readSaid,
  unmeasured,
  vitalsLine,
  vitalsOf,
  vitalsTrouble,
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
    expect(vitalsLine(app)).toBe('Crashes 1.42% · Launch 640 ms')
    expect(overLine(app)).toBe('Crashes over the limit')
    expect(overNumbers(app)).toBe('Crashes 1.42%, limit 1.09%')
    expect(vitalsTrouble({ vitals: [], error: 'Play refused the key' })).toBe(
      'Play refused the key',
    )
    expect(vitalsTrouble({ vitals: [crash] })).toBeUndefined()
    expect(vitalsLine({ vitals: [] })).toBeUndefined()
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
    const day = new Intl.DateTimeFormat(undefined, {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    }).format(Date.UTC(2026, 11, 2))
    expect(marks[1].title).toBe(`${day}: no data`)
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
    const day = 24 * 60 * 60
    const old = { ...app, refreshed_at: 1000, error: 'refused' }
    expect(oldNumbers(old, 1000 + 9 * day)).toStartWith('Numbers from ')
    expect(oldNumbers({ ...old, error: null }, 1000)).toBeUndefined()
    expect(oldNumbers({ ...old, vitals: [] }, 1000)).toBeUndefined()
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
