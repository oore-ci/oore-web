import { expect, test } from 'bun:test'
import { failure } from './failure'

test('a thing that is not there is named, in the daemon’s words', () => {
  expect(failure('Project not found', 404, '/apps/zzz', 'owner')).toEqual({
    title: 'Not found',
    says: 'App not found',
    refused: true,
    code: false,
  })
})

test('the browser’s own words never reach a person', () => {
  const lost = failure('Failed to fetch', undefined, '/releases', 'owner')
  expect(lost.title).toBe('Releases')
  expect(lost.says).toBe('This page did not load')
  expect(lost.refused).toBe(false)
  expect(
    failure('Internal Server Error', 500, '/builds/x', 'owner'),
  ).toMatchObject({ title: 'Build', says: 'This page did not load' })
})

test('a page for others keeps its name and says who it is for', () => {
  expect(failure('Forbidden', 403, '/settings/users', 'viewer')).toMatchObject({
    title: 'Users',
    says: 'This page is for people who run Oore',
    refused: true,
  })
})

test('missing code is told apart, as only a reload brings it', () => {
  const message = 'Failed to fetch dynamically imported module: /assets/x.js'
  expect(failure(message, undefined, '/builds', 'owner').code).toBe(true)
  expect(failure('Failed to fetch', undefined, '/builds', 'owner').code).toBe(
    false,
  )
})
