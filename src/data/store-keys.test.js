import { describe, expect, test } from 'bun:test'
import { editKey, freeSecret, keyError, newKey } from './store-keys'

describe('store keys', () => {
  test('a new App Store Connect key needs every part', () => {
    const edit = newKey('app_store')
    expect(keyError(edit, 0)).toEqual(['name', 'Name the key'])
    expect(keyError({ ...edit, name: 'Team' }, 0)).toEqual([
      'keyId',
      'Type the key ID',
    ])
    const full = { ...edit, name: 'Team', keyId: 'K1', issuerId: 'I1' }
    expect(keyError(full, 0)).toEqual(['files', 'Choose the .p8 file'])
    expect(keyError(full, 1)).toBe(undefined)
  })

  test('a stored key keeps its file', () => {
    const edit = editKey({
      id: 'k',
      kind: 'app_store_connect_key',
      name: 'Team',
      detail: 'K1',
      issuer_id: 'I1',
    })
    expect(edit.keyId).toBe('K1')
    expect(keyError(edit, 0)).toBe(undefined)
  })

  test('a Google account needs a name builds can read and its file', () => {
    const edit = { ...newKey('google_play'), name: 'PLAY' }
    expect(keyError(edit, 0)).toEqual(['files', 'Choose the .json file'])
    expect(keyError(edit, 1)).toBe(undefined)
    expect(keyError({ ...edit, name: 'my play' }, 1)?.[0]).toBe('name')
  })

  test('a new account never takes a name that is there', () => {
    expect(freeSecret([])).toBe('PLAY_SERVICE_ACCOUNT')
    expect(
      freeSecret([
        { name: 'PLAY_SERVICE_ACCOUNT' },
        { name: 'PLAY_SERVICE_ACCOUNT_2' },
      ]),
    ).toBe('PLAY_SERVICE_ACCOUNT_3')
  })
})
