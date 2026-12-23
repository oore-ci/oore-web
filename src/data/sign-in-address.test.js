import { expect, test } from 'bun:test'
import { signInAddress } from './sign-in-address'

test('an address others can open is handed out, localhost is not', () => {
  const at = (url) => signInAddress(new URL(url))
  expect(at('https://ci.acme.dev/settings/users')).toBe(
    'https://ci.acme.dev/login',
  )
  expect(at('http://oore.lan:4000/')).toBe('http://oore.lan:4000/login')
  expect(at('http://localhost:3000/')).toBe(undefined)
  expect(at('http://127.0.0.1:3000/')).toBe(undefined)
  expect(at('http://[::1]:3000/')).toBe(undefined)
})
