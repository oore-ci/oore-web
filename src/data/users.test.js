import { describe, expect, test } from 'bun:test'
import {
  givenRole,
  invitedLine,
  joinedAt,
  nameFrom,
  otherRoles,
  split,
  userEmail,
  userName,
  userRole,
  userStanding,
} from './users'

const user = (over) => ({
  email: 'dana@example.com',
  display_name: 'Dana Kim',
  role: 'developer',
  status: 'active',
  kind: 'person',
  ...over,
})

describe('accounts in words', () => {
  test('a name, and the email only beside a name', () => {
    expect(userName(user({}))).toBe('Dana Kim')
    expect(userEmail(user({}))).toBe('dana@example.com')
    expect(userName(user({ display_name: null }))).toBe('dana@example.com')
    expect(userEmail(user({ display_name: null }))).toBeUndefined()
    expect(userEmail(user({ kind: 'service' }))).toBeUndefined()
  })

  test('role and standing', () => {
    expect(userRole(user({ role: 'qa_viewer' }))).toBe('Tester')
    expect(userStanding(user({}))).toBeUndefined()
    expect(userStanding(user({ status: 'invited' }))).toBe('Invited')
    expect(userStanding(user({ status: 'disabled' }))).toBe('Disabled')
  })

  test('nobody joined by being invited', () => {
    expect(joinedAt(user({ created_at: 5 }))).toBe(5)
    expect(joinedAt(user({ created_at: 5, status: 'invited' }))).toBeUndefined()
    expect(invitedLine(['sam@acme.dev'])).toBe('Invited sam@acme.dev')
    expect(invitedLine(['a@b.co', 'c@b.co'])).toBe('Invited 2 people')
  })

  test('where an account can move', () => {
    const roles = (giver) => otherRoles(user({}), giver).map((role) => role.id)
    expect(roles('owner')).toEqual(['admin', 'qa_viewer'])
    // Only the owner makes an admin.
    expect(roles('admin')).toEqual(['qa_viewer'])
    expect(otherRoles(user({ role: 'owner' }), 'owner')).toEqual([])
    expect(otherRoles(user({ status: 'disabled' }), 'owner')).toEqual([])
    expect(givenRole('admin')).toBe('admin')
    expect(givenRole('owner')).toBeUndefined()
  })

  test('people apart from service accounts', () => {
    const sorted = split([
      user({ id: 'a' }),
      user({ id: 'b', kind: 'service' }),
    ])
    expect(sorted.people.map((one) => one.id)).toEqual(['a'])
    expect(sorted.services.map((one) => one.id)).toEqual(['b'])
  })
})

test('an address a reader may not look up is said as a name', () => {
  expect(nameFrom('jane.doe@acme.dev')).toBe('Jane Doe')
  expect(nameFrom('service-account+8f2c-11@oore.invalid')).toBe(
    'Service Account',
  )
  expect(nameFrom('mina-patel')).toBe('mina-patel')
  expect(nameFrom('+@acme.dev')).toBe('Somebody')
})
