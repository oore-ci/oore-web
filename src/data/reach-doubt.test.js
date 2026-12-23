import { afterAll, expect, test } from 'bun:test'
import { flush } from 'solid-js'

const { fetch } = globalThis
afterAll(() => {
  globalThis.fetch = fetch
  delete globalThis.document
})

test('a doubt about another Oore is not lost behind the last one', async () => {
  const asked = []
  globalThis.fetch = (request) =>
    new Promise((_, refuse) => {
      asked.push({ url: request.url, refuse })
    })
  globalThis.document = { hidden: false }
  globalThis.location ??= new URL('https://one.dev')
  const { holdSession } = await import('./session')
  const { asking, away, doubt, forgetReach } = await import('./reach')
  const signIn = (id) => {
    holdSession({
      instance: { id, label: id, baseUrl: `https://${id}.dev` },
      token: id,
    })
    forgetReach()
    flush()
  }
  signIn('one')
  const first = doubt()
  signIn('two')
  const second = doubt()
  await Bun.sleep(5)
  expect(asked.map(({ url }) => new URL(url).host)).toEqual([
    'one.dev',
    'two.dev',
  ])
  asked[0].refuse(new TypeError('Failed to fetch'))
  await first
  flush()
  expect([away(), asking()]).toEqual([false, true])
  asked[1].refuse(new TypeError('Failed to fetch'))
  await second
  flush()
  expect([away(), asking()]).toEqual([true, false])
  forgetReach()
})
