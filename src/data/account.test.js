import { expect, test } from 'bun:test'
import { accountLine, buildEvents } from './account'
import { userName } from './users'

test('a person goes by their name, or their email without one', () => {
  const named = {
    display_name: 'Alex Chen',
    email: 'alex@example.com',
    role: 'owner',
  }
  const unnamed = {
    display_name: ' ',
    email: 'sam@example.com',
    role: 'developer',
  }
  expect(userName(named)).toBe('Alex Chen')
  expect(accountLine(named)).toBe('alex@example.com · Owner')
  expect(userName(unnamed)).toBe('sam@example.com')
  expect(accountLine(unnamed)).toBe('Developer')
})

test('only a known choice of builds is taken', () => {
  expect(buildEvents('all')).toBe('all')
  expect(buildEvents('sometimes')).toBeUndefined()
})
