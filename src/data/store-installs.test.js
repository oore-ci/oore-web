import { describe, expect, test } from 'bun:test'
import { healthFigures, versionRows } from './app-health'
import {
  bucketChange,
  installsLine,
  installsOfRelease,
  installStats,
  spreadOf,
} from './store-installs'

const version = (version_code, version_name, devices, shares) => ({
  version_code,
  version_name,
  devices,
  shares,
})
const installs = {
  days: ['2026-12-26', '2026-12-27'],
  devices: 2000,
  versions: [
    version(141, '2.4.0', 500, [null, 0.25]),
    version(97, undefined, 1500, [1, 0.75]),
  ],
}
const app = {
  project_id: 'p1',
  store: 'google_play',
  app_identifier: 'com.shop',
  vitals: [],
  versions: [],
  issues: [],
  installs,
}
const release = {
  store: 'google_play',
  project_id: 'p1',
  package_name: 'com.shop',
  version_code: 141,
}

describe('installed devices', () => {
  test('stand in for Crashlytics where it does not count the store', () => {
    const [spread] = spreadOf([], [app])
    expect(spread.versions.map((of) => [of.version_name, of.build])).toEqual([
      ['2.4.0', '141'],
      ['Code 97', '97'],
    ])
    expect(healthFigures([app], [spread])[0]).toMatchObject({
      title: 'Adoption',
      value: '2.4.0',
      note: '25% Android',
    })
    const android = { store: 'google_play', days: [], versions: [] }
    const counting = { ...android, versions: [{ build: '141', shares: [] }] }
    expect(spreadOf([counting], [app])).toEqual([counting])
    // Crashlytics that was connected and counted nothing hides no reports.
    expect(spreadOf([android], [app])).toEqual([spread])
    expect(versionRows([app], [android])).toHaveLength(2)
    expect(spreadOf([android], [])).toEqual([android])
  })

  test('list a version that has too few people for a crash rate', () => {
    const rows = versionRows([app], [])
    expect(rows.map((row) => [row.title, row.installed, row.rare])).toEqual([
      ['2.4.0 (141)', '500', false],
      ['Code 97', '1,500', false],
    ])
    const counted = {
      store: 'google_play',
      days: ['2026-12-30'],
      versions: [{ version_name: '2.4.0', build: '141', shares: [0.3] }],
    }
    expect(versionRows([app], [counted])[0]).toMatchObject({
      share: '30%',
      installed: '500',
    })
  })

  test('belong to the release of the same app and code', () => {
    const { own } = installsOfRelease([app], release)
    expect(own.devices).toBe(500)
    expect(installStats(installs, own)).toEqual([
      {
        title: 'Installed on',
        value: '500',
        note: 'Devices, Google Play, 27 Dec',
      },
      { title: 'Share', value: '25%', note: 'Of 2,000 devices' },
    ])
    for (const other of [
      { store: 'app_store' },
      { package_name: 'com.other' },
      { project_id: 'p2' },
      { version_code: 142 },
    ]) {
      expect(installsOfRelease([app], { ...release, ...other })).toBeUndefined()
    }
  })

  test('keep the saved bucket unless someone changed it', () => {
    const savedBucket = 'pubsite_prod_1'
    expect(bucketChange({})).toBeUndefined()
    expect(bucketChange({ bucket: ' ' })).toBeUndefined()
    expect(bucketChange({ savedBucket })).toBeUndefined()
    expect(bucketChange({ savedBucket, bucket: savedBucket })).toBeUndefined()
    expect(bucketChange({ savedBucket, bucket: '' })).toBe('')
    expect(bucketChange({ bucket: ' gs://pubsite_prod_2 ' })).toBe(
      'gs://pubsite_prod_2',
    )
  })

  test('that were never read say no day', () => {
    const none = { days: [], versions: [], problem: { code: 'no_access' } }
    expect(installsLine(none)).toBe('Google Play')
    expect(spreadOf([], [{ ...app, installs: none }])).toEqual([])
  })
})
