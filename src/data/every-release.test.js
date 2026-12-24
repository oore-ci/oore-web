import { expect, test } from 'bun:test'
import { createOoreClient } from '@oore/client/client'
import { readRecentReleases } from './every-release'

/** A daemon with `count` releases, newest first; the oldest one is halted. */
function daemon(count) {
  const asked = []
  const all = Array.from({ length: count }, (_, at) => ({
    id: `r${at}`,
    state: at === count - 1 ? 'halted' : 'complete',
  }))
  const client = createOoreClient({
    baseUrl: 'https://oore.dev',
    fetch: async (input, init) => {
      const { searchParams } = new URL(new Request(input, init).url)
      asked.push(searchParams.get('state'))
      const states = searchParams.get('state')?.split(',')
      const found = all.filter((each) => !states || states.includes(each.state))
      const from = Number(searchParams.get('offset') ?? 0)
      return Response.json({
        releases: found.slice(from, from + 200),
        total: found.length,
      })
    },
  })
  return { asked, client }
}

test('a release that stopped long ago is still among the newest', async () => {
  const { client } = daemon(450)
  const { releases } = await readRecentReleases(client)
  expect(releases).toHaveLength(201)
  expect(releases.at(-1).state).toBe('halted')
})

test('a short list is asked for once', async () => {
  const { asked, client } = daemon(3)
  expect((await readRecentReleases(client)).releases).toHaveLength(3)
  expect(asked).toEqual([null])
})
