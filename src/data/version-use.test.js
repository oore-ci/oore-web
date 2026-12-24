import { describe, expect, test } from 'bun:test'
import {
  dayNames,
  latestShare,
  rateText,
  readLine,
  testerStats,
  turned,
  shareLines,
  ofRelease,
  versionStats,
} from './version-use'

const version = (version_name, build, shares = [], more = {}) => ({
  version_name,
  build,
  shares,
  ...more,
})

describe('who has a version', () => {
  test('is found by the exact build of a release', () => {
    const own = version('2.4.0', '141')
    const app = {
      stores: [
        { store: 'google_play', versions: [version('2.4.0', '9'), own] },
      ],
    }
    const release = {
      store: 'google_play',
      version_name: '2.4.0',
      version_code: 141,
    }
    expect(ofRelease(app, release)?.own).toBe(own)
    expect(ofRelease(app, { ...release, store: 'app_store' })).toBe(undefined)
    expect(ofRelease(app, { ...release, version_code: 142 })).toBe(undefined)
  })

  test('says yesterday while today has only just begun', () => {
    expect(latestShare({ shares: [0.1, 0.2] })).toEqual({
      share: 0.2,
      day: 'Today so far',
    })
    expect(latestShare({ shares: [0.1, null] })?.day).toBe('Yesterday')
    expect(latestShare({ shares: [0.1, null, null] })).toBe(undefined)
    expect(latestShare({ shares: [null, 0] })?.share).toBe(0)
  })

  test('is drawn beside the versions most devices have', () => {
    const days = ['2026-12-23', '2026-12-24']
    const lines = shareLines({
      days,
      versions: [
        version('2.5.0', '150', [null, 0.004]),
        version('2.4.0', '142', [null, 0.05]),
        version('2.4.0', '141', [0.2, 0.25]),
        version('2.3.0', '130', [0.7, 0.6]),
        version('2.2.0', '120', [0.08, 0.05]),
        version('2.1.0', '110', [0.02, null]),
      ],
    })
    expect(lines).toEqual([
      { name: '2.4.0 (142)', points: [null, 0.05], own: true },
      { name: '2.3.0', points: [0.7, 0.6], own: false },
      { name: '2.4.0 (141)', points: [0.2, 0.25], own: false },
      { name: 'Others', points: [0.1, 0.05] },
    ])
    expect(dayNames({ days })).toEqual(['23 Dec', '24 Dec'])
  })
})

describe('how a version does', () => {
  const own = {
    ...version('2.4.0', '141'),
    devices: 1780,
    crash_free: 0.9914,
    compared: {
      version_name: '2.3.1',
      build: '140',
      devices: 6510,
      crash_free: 0.9961,
    },
  }

  test('is worse or better only past chance, with enough devices', () => {
    expect(turned(own)?.text).toBe('Worse')
    expect(turned({ ...own, crash_free: 0.9995 })?.text).toBe('Better')
    expect(turned({ ...own, crash_free: 0.995 })?.text).toBe('Similar')
    expect(turned({ ...own, devices: 60 })).toBe(undefined)
    expect(turned({ ...own, compared: null })).toBe(undefined)
  })

  test('never rounds a crash away', () => {
    expect(rateText(0.99997)).toBe('99.99%')
    expect(rateText(1)).toBe('100.00%')
  })

  test('says when a number is not known', () => {
    expect(
      versionStats(version('2.5.0', '145')).map((stat) => stat.value),
    ).toEqual(['Unknown', 'Unknown', 'Unknown'])
    expect(readLine({ read_at: 760 }, 1000)).toBe('Crashlytics, read 4m ago')
  })

  test('is what testers did, on TestFlight', () => {
    const usage = {
      installs: 1,
      invites: 25,
      sessions: 214,
      crashes: 0,
      feedback: 2,
      read_at: 0,
    }
    expect(testerStats(usage, 600).map((stat) => stat.value)).toEqual([
      '1 tester',
      '214 times',
      '0',
    ])
  })
})
