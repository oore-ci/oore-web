import { createOoreClient } from '@oore/client/client'
import { afterEach, expect, test } from 'bun:test'
import { readEverySigning } from './every-signing'

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
})

const DAY = 86_400
const no = (status) => Response.json({ message: 'no' }, { status })

/** A daemon that answers these paths, and what it was asked. */
function daemon(answers) {
  const asked = []
  globalThis.fetch = async (request) => {
    const { pathname, search } = new URL(request.url)
    asked.push(pathname + search)
    return answers[pathname]?.() ?? no(404)
  }
  return asked
}

const api = () => createOoreClient({ baseUrl: 'https://a.example' })
const apps = async () => [{ id: 'a' }, { id: 'b' }]
const library = (id) => () =>
  Response.json({
    identities: [
      {
        id: `i-${id}`,
        project_id: id,
        name: 'Acme',
        kind: 'ios_distribution',
        expires_at: 5 * DAY,
        profiles: [{ bundle_id: 'com.acme', expires_at: 90 * DAY }],
      },
    ],
  })
const PER_APP = {
  '/v1/projects/a/signing-identities': library('a'),
  '/v1/projects/b/signing-identities': library('b'),
}
const ONE = {
  '/v1/signing/expiring': () =>
    Response.json({
      signing: [
        {
          key: 'pipeline-profile:pp1',
          project_id: 'b',
          project_name: 'Pay',
          kind: 'profile',
          bundle_id: 'com.acme.pay',
          name: 'Release',
          pipeline_id: 'l9',
          expires_at: 7 * DAY,
        },
      ],
    }),
}

test('a newer daemon is asked once, however many apps there are', async () => {
  const asked = daemon({ ...ONE, ...PER_APP })
  const answer = await readEverySigning(api(), true, () => {
    throw new Error('no need of the apps')
  })
  expect(asked).toEqual(['/v1/signing/expiring?days=30'])
  expect(answer).toEqual({
    partial: false,
    dates: [
      {
        key: 'pipeline-profile:pp1',
        projectId: 'b',
        appName: 'Pay',
        identityName: 'Release',
        pipelineId: 'l9',
        what: 'Profile for com.acme.pay',
        expiresAt: 7 * DAY,
      },
    ],
  })
})

test('an older daemon is asked app by app, and never for the new address', async () => {
  const asked = daemon(PER_APP)
  const { dates, partial } = await readEverySigning(api(), false, apps)
  expect(asked.toSorted((a, b) => a.localeCompare(b))).toEqual(
    Object.keys(PER_APP),
  )
  expect(partial).toBe(false)
  expect(
    dates.map((date) => date.key).toSorted((a, b) => a.localeCompare(b)),
  ).toEqual([
    'i-a:certificate',
    'i-a:profile:com.acme',
    'i-b:certificate',
    'i-b:profile:com.acme',
  ])
})

test('a daemon that did not say what it has is tried, then asked by app', async () => {
  const asked = daemon(PER_APP)
  expect((await readEverySigning(api(), undefined, apps)).dates).toHaveLength(4)
  expect(asked).toHaveLength(3)
})

test('a daemon that has it and fails is not asked 300 questions', async () => {
  const asked = daemon({ ...PER_APP, '/v1/signing/expiring': () => no(500) })
  await expect(readEverySigning(api(), undefined, apps)).rejects.toBeDefined()
  expect(asked).toHaveLength(1)
})

test('an app that does not answer is told from one that may not', async () => {
  const lost = '/v1/projects/b/signing-identities'
  daemon({ ...PER_APP, [lost]: () => no(500) })
  expect((await readEverySigning(api(), false, apps)).partial).toBe(true)
  daemon({ ...PER_APP, [lost]: () => no(403) })
  const refused = await readEverySigning(api(), false, apps)
  expect(refused.partial).toBe(false)
  expect(refused.dates).toHaveLength(2)
})
