import { describe, expect, test } from 'bun:test'
import { canMove, editError, editOf, kept } from './credential-edit'
import { EVERYONE } from './credentials'

const key = (more) => ({
  id: 'k',
  kind: 'secret',
  scope: 'project',
  project_id: 'p',
  name: 'TOKEN',
  ...more,
})
const file = { name: 'new.p12' }
const wrong = (credential, change, stored = []) =>
  editError(credential, { ...editOf(credential), ...change }, stored)?.[0]

describe('changing a stored key', () => {
  test('it starts as it is stored', () => {
    expect(editOf(key({ scope: 'instance', project_id: null })).who).toBe(
      EVERYONE,
    )
    const apple = key({
      kind: 'app_store_connect_key',
      detail: 'K1',
      issuer_id: 'I1',
    })
    expect(editOf(apple)).toMatchObject({
      who: 'p',
      keyId: 'K1',
      issuerId: 'I1',
      keyAlias: '',
    })
    expect(wrong(apple, {})).toBe(undefined)
  })

  test('another key ID needs the file that goes with it', () => {
    const apple = key({
      kind: 'app_store_connect_key',
      detail: 'K1',
      issuer_id: 'I1',
    })
    expect(wrong(apple, { keyId: 'K2' })).toBe('files')
    expect(wrong(apple, { keyId: 'K2', files: [file] })).toBe(undefined)
    expect(wrong(apple, { issuerId: ' ' })).toBe('issuerId')
  })

  test('another keystore needs its password', () => {
    const android = key({ kind: 'android_keystore', detail: 'upload' })
    expect(wrong(android, {})).toBe(undefined)
    expect(wrong(android, { files: [file] })).toBe('password')
    expect(wrong(android, { keyAlias: '' })).toBe('keyAlias')
  })

  test('one profile can go, but not the last', () => {
    const ios = key({ kind: 'ios_distribution' })
    const stored = ['com.a', 'com.b']
    const edit = { ...editOf(ios), dropped: ['com.a'] }
    expect(kept(stored, edit)).toEqual(['com.b'])
    expect(wrong(ios, { dropped: ['com.a'] }, stored)).toBe(undefined)
    expect(wrong(ios, { dropped: stored }, stored)).toBe('profiles')
    expect(wrong(ios, { dropped: stored, profiles: [file] }, stored)).toBe(
      undefined,
    )
  })

  test("secrets and accounts move, signing files and a pipeline's stay", () => {
    expect(canMove(key())).toBe(true)
    expect(canMove(key({ kind: 'ios_distribution' }))).toBe(false)
    expect(canMove(key({ pipeline_id: 'l' }))).toBe(false)
  })
})
