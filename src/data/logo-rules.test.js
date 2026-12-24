import { expect, test } from 'bun:test'
import { fitted, logoAddresses, logoSaid } from './logo-rules'

test('a logo is asked for at the daemon that has it', () => {
  const logo = (project_id, url) => ({ project_id, url, source: 'app' })
  const found = logoAddresses(
    [
      logo('a', '/v1/public/project-logos/k1'),
      logo('b', 'data:image/svg+xml,x'),
    ],
    'https://oore.acme.dev',
  )
  expect(found.get('a')).toBe(
    'https://oore.acme.dev/v1/public/project-logos/k1',
  )
  expect(found.get('b')).toBe('data:image/svg+xml,x')
})

test('an app without a logo says that none was found', () => {
  expect(logoSaid('custom')).toBe('Uploaded')
  expect(logoSaid(undefined)).toBe('None found in the repository')
})

test('a large picture shrinks to fit and a small one stays', () => {
  expect(fitted(2000, 1000, 512)).toEqual({ width: 512, height: 256 })
  expect(fitted(40, 20, 512)).toEqual({ width: 40, height: 20 })
})
