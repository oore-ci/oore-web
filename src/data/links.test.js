import { expect, test } from 'bun:test'
import { links } from './links'

const at = (address) => new URL(address, 'http://oore.test')

test('a thing opens beside the inbox when that is where you are', () => {
  expect(links.beside(at('/'), '/builds/b1')).toBe('/inbox/builds/b1')
  expect(links.beside(at('/inbox/builds/b1'), '/releases/r1')).toBe(
    '/inbox/releases/r1',
  )
  expect(links.beside(at('/'), '/apps/p1?tab=settings')).toBe(
    '/apps/p1?tab=settings',
  )
})

test('a list stays as it was narrowed while its rows are opened', () => {
  expect(links.beside(at('/?show=mine'), '/builds/b1')).toBe(
    '/inbox/builds/b1?show=mine',
  )
  expect(
    links.beside(
      at('/builds/b1?show=failed&step=Build&line=7'),
      links.build('b2'),
    ),
  ).toBe('/builds/b2?show=failed')
  // Another list has another filter.
  expect(links.beside(at('/builds/b1?show=failed'), '/releases/r1')).toBe(
    '/releases/r1',
  )
})

test('a thing that is not there leads back to its list', () => {
  expect(links.listOf('/builds/nope')).toBe('/builds')
  expect(links.listOf('/apps/a/pipelines/b')).toBe('/apps')
  expect(links.listOf('/settings/users/nope')).toBe('/settings/users')
  expect(links.listOf('/settings/general')).toBe('/')
  expect(links.listOf('/inbox/builds/nope')).toBe('/')
})
