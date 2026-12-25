import { describe, expect, test } from 'bun:test'
import { NEW } from './credentials'
import { firebaseError, firebaseLine } from './firebase'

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

  test('says how the last read went', () => {
    const connection = {
      service_account_secret: 'PLAY',
      service_account_secret_present: true,
      apps: [
        { platform: 'android', read_at: 400 },
        { platform: 'ios', read_at: 760 },
      ],
    }
    const says = (more) => firebaseLine({ ...connection, ...more }, 1000)
    expect(says({})).toEqual({
      text: 'Android, iPhone · read 10m ago',
      wrong: false,
    })
    expect(says({ apps: [{ platform: 'ios' }] }).text).toBe(
      'iPhone · first read soon',
    )
    expect(
      says({ apps: [{ platform: 'ios', read_at: 1, error: 'API off' }] }),
    ).toEqual({ text: 'iPhone: API off', wrong: true })
    expect(says({ service_account_secret_present: false }).wrong).toBe(true)
  })
})
