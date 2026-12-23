import { createOoreClient } from '@oore/client/client'
import { afterEach, expect, test } from 'bun:test'
import { readEveryApp } from './every-app'

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
})

const apps = (count) =>
  Array.from({ length: count }, (_, at) => ({ id: `app-${at}`, name: `${at}` }))

/** A daemon that gives at most `most` at a time, and what it was asked. */
function daemon(all, most = 200) {
  const asked = []
  globalThis.fetch = async (request) => {
    const query = new URL(request.url).searchParams
    const offset = Number(query.get('offset') ?? 0)
    asked.push({ offset, sort: query.get('sort') })
    const limit = Math.min(most, Number(query.get('limit')))
    return Response.json({
      projects: all.slice(offset, offset + limit),
      total: all.length,
    })
  }
  return asked
}

const read = () =>
  readEveryApp(createOoreClient({ baseUrl: 'https://a.example' }))

test('reads every page, the followed and lately built first', async () => {
  const asked = daemon(apps(450))
  const { projects, total } = await read()
  expect(projects.map((app) => app.id)).toEqual(apps(450).map((app) => app.id))
  expect(total).toBe(450)
  expect(asked).toEqual([
    { offset: 0, sort: 'activity' },
    { offset: 200, sort: 'activity' },
    { offset: 400, sort: 'activity' },
  ])
})

test('one page is one question, and so is an Oore with no app', async () => {
  const asked = daemon(apps(200))
  expect((await read()).total).toBe(200)
  expect(asked).toHaveLength(1)
  const none = daemon([])
  expect(await read()).toEqual({ projects: [], total: 0 })
  expect(none).toHaveLength(1)
})

test('a daemon that gives fewer at a time is still read to the end', async () => {
  daemon(apps(120), 50)
  expect((await read()).projects).toHaveLength(120)
})

test('an app that moved between two pages is listed once', async () => {
  const all = apps(201)
  all[200] = all[199]
  daemon(all)
  expect((await read()).projects).toHaveLength(200)
})

test('a page that fails fails the answer: a part is not every app', async () => {
  daemon(apps(300))
  const good = globalThis.fetch
  globalThis.fetch = (request) =>
    request.url.includes('offset=200')
      ? Promise.resolve(Response.json({ message: 'no' }, { status: 500 }))
      : good(request)
  await expect(read()).rejects.toBeDefined()
})
