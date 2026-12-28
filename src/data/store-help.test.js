import { expect, test } from 'bun:test'
import { emailOf, keyIdOf } from './store-help'

test("an App Store key's file name gives its Key ID", () => {
  expect(keyIdOf('AuthKey_2X9R4HXF34.p8')).toBe('2X9R4HXF34')
  expect(keyIdOf('AuthKey_2X9R4HXF34 (1).p8')).toBe('2X9R4HXF34')
  expect(keyIdOf('key.p8')).toBeUndefined()
})

test("a service account's file gives its email, and other files nothing", () => {
  expect(emailOf('{"client_email":"oore-ci@p.iam.gserviceaccount.com"}')).toBe(
    'oore-ci@p.iam.gserviceaccount.com',
  )
  expect(emailOf('{"client_email":3}')).toBeUndefined()
  expect(emailOf('not json')).toBeUndefined()
})
