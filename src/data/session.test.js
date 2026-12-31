import { afterEach, beforeEach, expect, mock, test } from 'bun:test'
import { flush } from 'solid-js'

const store = () => {
  const kept = new Map()
  return {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => kept.set(key, String(value)),
    removeItem: (key) => kept.delete(key),
  }
}
const before = {
  location: globalThis.location,
  localStorage: globalThis.localStorage,
  sessionStorage: globalThis.sessionStorage,
}
const reload = mock()
beforeEach(() => {
  reload.mockClear()
  globalThis.location = { host: 'oore', origin: 'http://oore', reload }
  globalThis.localStorage = store()
  globalThis.sessionStorage = store()
})
afterEach(() => Object.assign(globalThis, before))

const SOON = Math.floor(Date.now() / 1000) + 3600
/** What a sign-in in any tab writes. */
const signIn = (token, user_id) => {
  localStorage.setItem('oore_auth_token_local', token)
  localStorage.setItem('oore_auth_expires_local', SOON)
  localStorage.setItem(
    'oore_auth_user_local',
    JSON.stringify({ role: 'developer', user_id }),
  )
}
const opened = async (token, user_id) => {
  const page = await import('./session')
  signIn(token, user_id)
  page.restoreSession()
  flush()
  return page
}

test('an old tab whose session ends keeps the newer sign-in', async () => {
  const page = await opened('old', 'ann')
  signIn('new', 'ann')
  page.endSession('old')
  flush()
  expect(localStorage.getItem('oore_auth_token_local')).toBe('new')
  expect(page.session().token).toBe('new')
  expect(reload).not.toHaveBeenCalled()
})

test('a session that ends with no other is forgotten', async () => {
  const page = await opened('old', 'ann')
  page.endSession('old')
  flush()
  expect(localStorage.getItem('oore_auth_token_local')).toBeNull()
  expect(page.session().token).toBeUndefined()
})

test('another tab signing in again wakes this one, for the same person', async () => {
  const page = await opened('old', 'ann')
  page.endSession('old')
  flush()
  signIn('new', 'ann')
  page.followSignIn()
  flush()
  expect(page.session().token).toBe('new')
  expect(reload).not.toHaveBeenCalled()
})

test('someone else signing in loads the page afresh', async () => {
  const page = await opened('old', 'ann')
  page.endSession('old')
  flush()
  signIn('new', 'bob')
  page.followSignIn()
  flush()
  expect(reload).toHaveBeenCalledTimes(1)
  expect(page.session().token).toBeUndefined()
})

test('a role that changed since the sign-in is taken over and kept', async () => {
  const page = await opened('one', 'ann')
  const { takeRole } = await import('./session-edit')
  takeRole({ id: 'bob', role: 'owner' })
  flush()
  expect(page.session().role).toBe('developer')
  takeRole({ id: 'ann', role: 'admin' })
  flush()
  expect(page.session()).toMatchObject({ token: 'one', role: 'admin' })
  expect(page.restoreSession().role).toBe('admin')
})

test('the last answers of a page are not kept for whoever signed in since', async () => {
  const { keepOnLeave } = await import('./keep-answers')
  await opened('old', 'ann')
  const query = {
    queryKey: ['local', { _id: 'listProjects' }],
    state: { data: ['shop'], dataUpdatedAt: 1, status: 'success' },
  }
  const listens = globalThis.addEventListener
  let leave
  globalThis.addEventListener = (_, act) => (leave = act)
  keepOnLeave({ getQueryCache: () => ({ getAll: () => [query] }) })
  globalThis.addEventListener = listens
  const { keptKey } = await import('./session')
  leave()
  expect(sessionStorage.getItem(keptKey('local'))).toContain('shop')
  sessionStorage.removeItem(keptKey('local'))
  signIn('new', 'bob')
  leave()
  expect(sessionStorage.getItem(keptKey('local'))).toBeNull()
})
