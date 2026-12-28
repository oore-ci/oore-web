import { afterAll, afterEach, beforeAll, expect, test } from 'bun:test'
import {
  children,
  createComponent,
  createMemo,
  createRenderEffect,
  createRoot,
  flush,
  Loading,
} from 'solid-js'

const kept = new Map()
const storage = {
  getItem: (key) => kept.get(key) ?? null,
  setItem: (key, value) => void kept.set(key, value),
  removeItem: (key) => void kept.delete(key),
}
/** What a browser has and a test does not, until this file is done. */
const lent = []
const given = (name, value) => {
  if (name in globalThis) return
  globalThis[name] = value
  lent.push(name)
}
const NOTE = { build_id: 'b', feedback_id: 'n' }

let hooks
let QueryClientProvider
let cache
const asks = globalThis.fetch

beforeAll(async () => {
  // Without a window a query runs as it does on a server, and never waits.
  given('window', globalThis)
  ;({ QueryClientProvider } = await import('@tanstack/solid-query'))
  given('localStorage', storage)
  given('sessionStorage', storage)
  given('location', new URL('https://a.example/'))
  const { restoreSession, INSTANCES_KEY, tokenKey, expiresKey } =
    await import('./session')
  localStorage.setItem(
    INSTANCES_KEY,
    JSON.stringify({
      version: 0,
      state: {
        activeInstanceId: 'first',
        instances: {
          first: { id: 'first', label: 'A', url: 'https://a.example' },
        },
      },
    }),
  )
  localStorage.setItem(tokenKey('first'), 'token')
  localStorage.setItem(
    expiresKey('first'),
    String(Math.floor(Date.now() / 1000) + 3600),
  )
  restoreSession()
  flush()
  ;({ cache } = await import('./cache'))
  const { useBuildFiles } = await import('./use-tester-builds')
  const { useLatestLinks, useScreenshot } = await import('./sharing-actions')
  hooks = {
    files: () => useBuildFiles(() => [{ id: 'b' }]),
    links: () => useLatestLinks(() => ['p']),
    screenshot: () =>
      useScreenshot(
        () => NOTE.build_id,
        () => NOTE.feedback_id,
      ),
  }
})

afterAll(() => {
  for (const name of lent) delete globalThis[name]
})

afterEach(() => {
  globalThis.fetch = asks
  cache.clear()
})

/** Tries again for as long as an answer may take to go around. */
async function settles(check, left = 50) {
  await Bun.sleep(5)
  flush()
  try {
    check()
  } catch (cause) {
    if (left === 0) throw cause
    await settles(check, left - 1)
  }
}

test.each(['files', 'links', 'screenshot'])(
  'the page draws before its %s answer, and a refusal is said',
  async (name) => {
    const answers = Promise.withResolvers()
    globalThis.fetch = async () => {
      await answers.promise
      return Response.json({ error: 'No', code: 'no' }, { status: 403 })
    }
    const Page = () => {
      const { failed } = hooks[name]()
      return createComponent(Loading, {
        fallback: 'empty',
        get children() {
          return createMemo(() => (failed() ? 'did not load' : 'drawn'))
        },
      })
    }
    let shown
    const dispose = createRoot((end) => {
      const page = createComponent(QueryClientProvider, {
        client: cache,
        get children() {
          return createComponent(Page, {})
        },
      })
      createRenderEffect(
        children(() => page),
        (now) => {
          shown = now
        },
      )
      return end
    })
    try {
      await settles(() => expect(shown).toBe('drawn'))
      answers.resolve()
      await settles(() => expect(shown).toBe('did not load'))
    } finally {
      dispose()
    }
  },
)
