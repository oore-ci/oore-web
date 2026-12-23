import { expect, test } from 'bun:test'
import { fileLabel } from './file-labels'

const apk = (name) => ({ artifact_type: 'apk', name })

test('a split build names the phones each file is for', () => {
  const all = [
    apk('app-armeabi-v7a-release.apk'),
    apk('app-arm64-v8a-release.apk'),
    apk('app-x86_64-release.apk'),
    apk('app-release.apk'),
  ]
  expect(all.map((file) => fileLabel(file, all))).toEqual([
    'Android, older phones',
    'Android, most phones',
    'Android, emulators',
    'Android',
  ])
})

test('one file is for the phones it is for', () => {
  const [only] = [apk('app-arm64-v8a-release.apk')]
  const ios = { artifact_type: 'ipa', name: 'Shop.ipa' }
  expect(fileLabel(only, [only, ios])).toBe('Android')
  expect(fileLabel(ios, [only, ios])).toBe('iPhone')
})
