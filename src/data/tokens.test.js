import { describe, expect, test } from 'bun:test'
import {
  abilitiesLine,
  asksLine,
  newToken,
  runnerToken,
  sortedTokens,
  tokenBody,
  tokenReach,
  tokenRole,
  tokenRoles,
  tokenWord,
} from './tokens'

const NOW = 1_800_000_000
const token = (over) => ({
  name: 'CI',
  prefix: 'oore_3fa9',
  role: 'developer',
  abilities: ['read', 'build'],
  approval_abilities: [],
  is_expired: false,
  is_revoked: false,
  created_at: NOW - 1000,
  ...over,
})

describe('API tokens in words', () => {
  test('a token never outranks its maker or its account', () => {
    expect(tokenRoles('admin').map((role) => role.id)).toEqual([
      'admin',
      'developer',
      'qa_viewer',
    ])
    expect(tokenRoles('owner', 'developer').map((role) => role.id)).toEqual([
      'developer',
      'qa_viewer',
    ])
    expect(tokenRoles(undefined).map((role) => role.id)).toEqual(['qa_viewer'])
  })

  test('what a new token asks the daemon for', () => {
    const edit = {
      ...newToken('developer'),
      name: ' CI ',
      asks: ['build', 'manage'],
      apps: ['p1'],
    }
    expect(tokenBody(edit, NOW)).toEqual({
      name: 'CI',
      role: 'developer',
      expires_at: NOW + 90 * 86_400,
      abilities: ['read', 'build'],
      approval_abilities: ['build'],
      project_ids: ['p1'],
      service_account_id: undefined,
    })
    expect(tokenBody({ ...edit, expiry: 'never' }, NOW).expires_at).toBe(
      undefined,
    )
  })

  test('its cells in the list', () => {
    const asking = token({ approval_abilities: ['build'] })
    expect(tokenRole(asking)).toBe('Developer')
    expect(abilitiesLine(asking)).toBe('Build, read')
    expect(asksLine(asking)).toBe('Asks first: Build')
    expect(asksLine(token({}))).toBeUndefined()
    expect(tokenWord(token({ is_revoked: true }))).toBe('Revoked')
    expect(tokenWord(token({ is_expired: true }))).toBe('Expired')
    expect(tokenWord(token({}))).toBe('Active')
  })

  test('a token kept to some apps never reads as all of them', () => {
    const apps = [
      { id: 'a', name: 'Shop' },
      { id: 'b', name: 'Pay' },
    ]
    expect(tokenReach(token({}), apps).line).toBe('All apps')
    expect(tokenReach(token({ project_ids: ['a'] }), apps).line).toBe('Shop')
    expect(tokenReach(token({ project_ids: ['a'] }), []).line).toBe('1 app')
    expect(tokenReach(token({ project_ids: ['a', 'b'] }), apps)).toEqual({
      line: '2 apps',
      names: 'Pay, Shop',
    })
    expect(tokenReach(token({ project_ids: ['a', 'b'] }), []).line).toBe(
      '2 apps',
    )
  })

  test('tokens that work come first', () => {
    expect(
      sortedTokens([
        token({ id: 'dead', is_revoked: true, created_at: NOW }),
        token({ id: 'old', created_at: NOW - 50 }),
        token({ id: 'new', created_at: NOW - 10 }),
      ]).map((one) => one.id),
    ).toEqual(['new', 'old', 'dead'])
  })
})

test('a token for a new runner may add one', () => {
  const body = tokenBody(runnerToken(), NOW)
  expect(body.role).toBe('admin')
  expect(body.abilities).toContain('manage')
})
