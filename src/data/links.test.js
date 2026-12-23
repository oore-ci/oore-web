import { expect, test } from 'bun:test'
import { links } from './links'

test('a thing that is not there leads back to its list', () => {
  expect(links.listOf('/builds/nope')).toBe('/builds')
  expect(links.listOf('/apps/a/pipelines/b')).toBe('/apps')
  expect(links.listOf('/settings/users/nope')).toBe('/settings/users')
  expect(links.listOf('/settings/general')).toBe('/')
})
