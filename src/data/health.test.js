import { describe, expect, test } from 'bun:test'
import {
  issuesOf,
  overLine,
  readings,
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
        { label: '1 Dec', value: 0.01 },
        { label: '2 Dec', value: null },
        { label: '3 Dec', value: 0.02 },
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
    expect(vitalsTrouble({ vitals: [], error: 'Play refused the key' })).toBe(
      'Play refused the key',
    )
    expect(vitalsTrouble({ vitals: [crash] })).toBeUndefined()
    expect(vitalsLine({ vitals: [] })).toBeUndefined()
  })

  test('is drawn against the limit, a mark for each day it is known', () => {
    const [crashes, launch] = readings(app)
    expect(crashes.limitAt).toBe(0.5)
    expect(crashes.share).toBeCloseTo(0.65, 2)
    expect(crashes.moved).toBe('1.00% to 2.00%')
    expect(crashes.marks.map((mark) => mark.is)).toEqual(['ok', 'bad'])
    expect(launch.limitAt).toBeUndefined()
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
