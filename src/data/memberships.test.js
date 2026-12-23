import { createOoreClient } from '@oore/client/client'
import { afterEach, expect, test } from 'bun:test'
import { reach, readUserApps, uncounted } from './memberships'

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
})

const user = (over) => ({ id: 'mina', role: 'developer', ...over })
const inShop = [{ app: { id: 's', name: 'Shop' }, userId: 'mina' }]

test('a newer daemon counts the apps, an older one is asked for members', () => {
  expect(uncounted(user({ project_count: 0 }))).toBe(false)
  expect(reach(user({ project_count: 0 }), undefined)).toBe('No apps')
  expect(reach(user({ project_count: 41 }), inShop)).toBe('41 apps')
  expect(uncounted(user())).toBe(true)
  expect(reach(user(), undefined)).toBeUndefined()
  expect(reach(user(), inShop)).toBe('1 app')
  // Owners and admins are in every app, whatever is counted.
  expect(uncounted(user({ role: 'admin' }))).toBe(false)
  expect(reach(user({ role: 'admin', project_count: 3 }), [])).toBe('Every app')
})

test("a person's apps come in one answer", async () => {
  const asked = []
  globalThis.fetch = async (request) => {
    asked.push(new URL(request.url).pathname)
    return Response.json({
      all_projects: false,
      projects: [{ project_id: 's', project_name: 'Shop', role: 'viewer' }],
    })
  }
  const api = createOoreClient({ baseUrl: 'https://a.example' })
  expect(await readUserApps(api, 'mina')).toEqual([
    { app: { id: 's', name: 'Shop' }, userId: 'mina', role: 'viewer' },
  ])
  expect(asked).toEqual(['/v1/users/mina/projects'])
})
