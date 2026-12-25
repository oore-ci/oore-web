import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { createEffect, createRoot, createSignal, flush } from 'solid-js'

// A page that asks for nothing yet, such as one with a query that waits for
// another, has to be let go when it is left. Tests and `bun run dev` load
// one file of Solid Query and a build loads the other; both are patched.
const FILES = ['dev.js', 'index.js']
const PAGES = 50

const hadWindow = 'window' in globalThis
beforeAll(() => {
  // Without a window Solid Query believes it is on a server.
  if (!hadWindow) globalThis.window = globalThis
})
afterAll(() => {
  if (!hadWindow) delete globalThis.window
})

// A copy of its own: another test may have loaded it without a window.
const load = (file) =>
  import(`../../node_modules/@tanstack/solid-query/build/${file}?left-behind`)

const settle = () => new Promise((done) => setTimeout(done, 0))

/** Waits for as many answers as are due, however busy this machine is. */
async function shown(page, count) {
  while (page.seen.length < count) await settle()
  return page.seen
}

/** Opens a page that reads one query, and says what it was shown. */
function open({ useQuery }, client, options) {
  const page = { seen: [] }
  page.leave = createRoot((dispose) => {
    const query = useQuery(options, () => client)
    createEffect(
      () => query.data,
      (data) => {
        page.seen.push(data)
      },
    )
    return dispose
  })
  flush()
  return page
}

describe.each(FILES)('a query that is off, in %s', (file) => {
  test('lets go of the page that read it', async () => {
    const lib = await load(file)
    const client = new lib.QueryClient()
    const pages = []
    // Its own function, so that no variable here still holds a page.
    const visit = (at) => {
      const held = { at }
      pages.push(new WeakRef(held))
      const { leave } = open(lib, client, () => ({
        queryKey: ['off'],
        queryFn: () => held,
        enabled: false,
      }))
      leave()
      flush()
    }
    for (let at = 0; at < PAGES; at++) visit(at)
    client.clear()
    // Reading a WeakRef keeps what it holds until the next tick, so each
    // round looks only once, after a tick.
    let kept = PAGES
    for (let round = 0; round < 50 && kept >= PAGES / 5; round++) {
      await settle()
      Bun.gc(true)
      kept = pages.filter((page) => page.deref()).length
    }
    // The collector may miss a few that are still on the stack.
    expect(kept).toBeLessThan(PAGES / 5)
  })

  test('shows the answer once it is turned on', async () => {
    const lib = await load(file)
    const client = new lib.QueryClient()
    const [enabled, setEnabled] = createSignal(false)
    const page = open(lib, client, () => ({
      queryKey: ['later'],
      queryFn: async () => 'answer',
      enabled: enabled(),
    }))
    await settle()
    expect(page.seen).toEqual([])
    setEnabled(true)
    flush()
    expect(await shown(page, 1)).toEqual(['answer'])
    page.leave()
  })

  test('shows an answer that something else puts there', async () => {
    const lib = await load(file)
    const client = new lib.QueryClient()
    const page = open(lib, client, () => ({
      queryKey: ['put'],
      queryFn: lib.skipToken,
    }))
    await settle()
    expect(page.seen).toEqual([])
    client.setQueryData(['put'], 'given')
    flush()
    expect(await shown(page, 1)).toEqual(['given'])
    page.leave()
  })

  test('is off, on, and off again for another key', async () => {
    const lib = await load(file)
    const client = new lib.QueryClient()
    const [key, setKey] = createSignal('')
    const page = open(lib, client, () => ({
      queryKey: ['one', key()],
      queryFn: async ({ queryKey }) => `about ${queryKey[1]}`,
      enabled: key() !== '',
    }))
    setKey('a')
    flush()
    expect(await shown(page, 1)).toEqual(['about a'])
    setKey('')
    flush()
    await settle()
    expect(page.seen).toEqual(['about a'])
    setKey('b')
    flush()
    expect(await shown(page, 2)).toEqual(['about a', 'about b'])
    page.leave()
  })
})
