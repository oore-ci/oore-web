import { expect, test } from 'bun:test'
import { afterInstall, phonesOpen } from './phone-code'

const build = (origin) => `${origin}/builds/build-1`

test('no code of localhost is shown on localhost', () => {
  for (const host of ['localhost', '127.0.0.1', '[::1]']) {
    const { hostname } = new URL(`http://${host}:4801`)
    expect(phonesOpen(build(`http://${host}:4801`), hostname)).toBe(false)
  }
  expect(phonesOpen('', 'localhost')).toBe(false)
})

test('on localhost, a link that the daemon made for another host has a code', () => {
  expect(phonesOpen('https://ci.acme.dev/i/abc', 'localhost')).toBe(true)
  expect(phonesOpen('http://127.0.0.1:8787/i/abc', 'localhost')).toBe(false)
})

test('on every other host each code stands as it did', () => {
  for (const origin of [
    'https://ci.acme.dev',
    'http://192.168.1.20:4801',
    'http://10.0.0.5',
    'http://mac-mini.local:4801',
    'https://localhost.acme.dev',
    'http://127.example.com',
    'https://mac.tail1234.ts.net',
  ]) {
    const { hostname } = new URL(origin)
    expect(phonesOpen(build(origin), hostname)).toBe(true)
    expect(phonesOpen('http://localhost/i/abc', hostname)).toBe(true)
  }
})

test('a phone is told what comes after Install, a computer is not', () => {
  expect(afterInstall('iphone')).toContain('Home Screen')
  expect(afterInstall('webview')).toBe(afterInstall('iphone'))
  expect(afterInstall('android')).toContain('Android')
  expect(afterInstall('other')).toBeUndefined()
})
