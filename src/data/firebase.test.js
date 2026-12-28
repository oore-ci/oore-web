import { describe, expect, test } from 'bun:test'
import { NEW } from './credentials'
import {
  appChoices,
  firebaseError,
  firebaseLine,
  refusals,
  sameApp,
} from './firebase'

const edit = {
  secret: 'PLAY',
  files: [],
  android: ' 1:42:android:0a1b ',
  ios: '',
}

describe('connecting Firebase', () => {
  test('needs an account and one app ID in its own field', () => {
    const wrongField = (more) => firebaseError({ ...edit, ...more })?.[0]
    expect(wrongField({})).toBe(undefined)
    expect(wrongField({ ios: '1:42:ios:0a1b', android: '' })).toBe(undefined)
    expect(wrongField({ secret: NEW })).toBe('files')
    expect(wrongField({ android: ' ' })).toBe('android')
    expect(wrongField({ android: '1:42:ios:0a1b' })).toBe('android')
    expect(wrongField({ ios: 'com.example.app' })).toBe('ios')
  })

  test('says whose account it is and how the last read went', () => {
    const app = (platform, status) => ({ platform, status })
    const connection = {
      service_account_secret: 'PLAY',
      service_account_secret_present: true,
      account: 'publisher@acme.iam.gserviceaccount.com',
      shared: true,
      apps: [
        app('android', { reading: false, checked_at: 400 }),
        app('ios', { reading: false, checked_at: 760 }),
      ],
    }
    const says = (more) => firebaseLine({ ...connection, ...more }, 1000)
    expect(says({})).toEqual({
      text: 'publisher@acme · Shared · Read 10m ago',
      wrong: false,
    })
    expect(says({ apps: [app('ios', { reading: true })] }).text).toContain(
      'Reading now',
    )
    const problem = { code: 'no_access', message: 'No role', detail: '403' }
    expect(
      says({ apps: [app('ios', { reading: false, problem })] }).wrong,
    ).toBe(true)
    expect(says({ service_account_secret_present: false }).wrong).toBe(true)
  })

  test('says once what stops both phones', () => {
    const problem = { code: 'credential', message: 'Not accepted' }
    const app = (platform, more) => ({
      platform,
      status: { reading: false, problem: { ...problem, ...more } },
    })
    const titles = (apps) => refusals(apps).map((each) => each.title)
    expect(titles([app('android'), app('ios')])).toEqual(['Firebase'])
    expect(titles([app('android'), app('ios', { fix_url: 'x' })])).toEqual([
      'Firebase for Android',
      'Firebase for iPhone',
    ])
    const fine = { platform: 'android', status: { reading: false } }
    expect(titles([fine, app('ios')])).toEqual(['Firebase for iPhone'])
    expect(titles([])).toEqual([])
  })

  test('offers the apps of one phone, and starts from the same app', () => {
    const app = (platform, app_id, identifier) => ({
      platform,
      app_id,
      identifier,
      firebase_project: 'acme',
    })
    const found = [
      app('android', '1:1:android:a', 'com.acme.shop'),
      app('ios', '1:1:ios:a', 'com.acme.shop'),
    ]
    expect(appChoices(found, 'ios', '')).toEqual([
      { id: '1:1:ios:a', title: 'com.acme.shop · acme' },
      { id: '', title: 'None' },
    ])
    // What is connected stays, though the account no longer sees it.
    expect(appChoices(found, 'ios', '1:2:ios:b')[1].id).toBe('1:2:ios:b')
    expect(sameApp(found, 'android', 'com.acme.shop')).toBe('1:1:android:a')
    expect(sameApp(found, 'android', undefined)).toBe('')
  })
})
