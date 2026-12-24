import { expect, test } from 'bun:test'
import { goodBuilds, readyToInstall } from './ready'

const NOW = 1_800_000_000
const app = { id: 'a' }
const build = (id, over) => ({
  id,
  project_id: 'a',
  status: 'succeeded',
  ...over,
})
const signed = {
  ios_app: {
    bundle_identifier: 'x.y',
    display_name: 'X',
    version: '1',
    build_number: '1',
  },
  ios_signing: {
    effective_export_method: 'ad-hoc',
    bundle_ids: ['x.y'],
  },
}
const file = (build_id, artifact_type) => ({
  id: `${build_id}-${artifact_type}`,
  build_id,
  artifact_type,
  state: 'available',
  created_at: NOW,
  metadata: artifact_type === 'ipa' ? signed : {},
})
const said = (rows) => rows.map((each) => `${each.build.id} ${each.on}`)

test('one build for both phones is one row', () => {
  const good = goodBuilds([app], [build('2', { status: 'failed' }), build('1')])
  const files = [file('1', 'apk'), file('1', 'ipa')]
  expect(said(readyToInstall([app], good, files, 'other', NOW))).toEqual([
    '1 Android · iOS',
  ])
})

test('phones built apart are a row each on a desk, and one on a phone', () => {
  const good = [build('3'), build('2'), build('1')]
  const files = [file('3', 'aab'), file('2', 'ipa'), file('1', 'apk')]
  expect(said(readyToInstall([app], good, files, 'other', NOW))).toEqual([
    '1 Android',
    '2 iOS',
  ])
  expect(said(readyToInstall([app], good, files, 'iphone', NOW))).toEqual([
    '2 iOS',
  ])
})

test('an app without a file that installs has no row', () => {
  const files = [file('1', 'aab')]
  expect(readyToInstall([app], [build('1')], files, 'android', NOW)).toEqual([])
})
