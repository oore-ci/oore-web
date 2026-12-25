import { describe, expect, test } from 'bun:test'
import { nameOfFile, stillNeeds } from './signing'

describe('signing library', () => {
  test('an upload says which field still needs an answer', () => {
    const file = { name: 'a.p12' }
    const base = {
      kind: 'ios_distribution',
      name: 'Shop',
      file,
      password: '',
      profiles: [],
      keyAlias: '',
      keyPassword: '',
    }
    expect(stillNeeds({ ...base, file: undefined })?.[0]).toBe('file')
    expect(stillNeeds(base)?.[0]).toBe('profiles')
    expect(stillNeeds({ ...base, profiles: [file] })).toBeUndefined()
    expect(stillNeeds({ ...base, name: ' ', profiles: [file] })?.[0]).toBe(
      'name',
    )
    const android = { ...base, kind: 'android_keystore' }
    expect(stillNeeds(android)?.[0]).toBe('keyAlias')
    expect(stillNeeds({ ...android, keyAlias: 'upload' })).toBeUndefined()
  })

  test('an identity is named after its file', () => {
    expect(nameOfFile({ name: 'upload-keystore.jks' })).toBe('upload-keystore')
    expect(nameOfFile(undefined)).toBe('')
  })
})
