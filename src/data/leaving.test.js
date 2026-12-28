import { afterAll, beforeEach, expect, test } from 'bun:test'

const { fetch } = globalThis
const kept = new Map()
const storage = {
  getItem: (key) => kept.get(key) ?? null,
  setItem: (key, value) => void kept.set(key, value),
  removeItem: (key) => void kept.delete(key),
}
const before = Object.fromEntries(
  ['location', 'localStorage', 'sessionStorage'].map((name) => [
    name,
    Object.getOwnPropertyDescriptor(globalThis, name),
  ]),
)
const put = (name, value) =>
  Object.defineProperty(globalThis, name, { value, configurable: true })
let went = []

beforeEach(() => {
  went = []
  put('localStorage', storage)
  put('sessionStorage', storage)
  put('location', {
    href: 'https://ci.acme.dev/login',
    origin: 'https://ci.acme.dev',
    host: 'ci.acme.dev',
    assign: (address) => void went.push(address),
  })
})
afterAll(() => {
  globalThis.fetch = fetch
  for (const [name, had] of Object.entries(before)) {
    if (had) Object.defineProperty(globalThis, name, had)
    else delete globalThis[name]
  }
})

async function signedInTo(baseUrl) {
  const { flush } = await import('solid-js')
  const { holdSession } = await import('./session')
  holdSession({ instance: { id: 'one', label: 'one', baseUrl }, token: 'key' })
  flush()
}

test('only whole http and https addresses are web addresses', async () => {
  const { webAddress } = await import('./leaving')
  for (const good of ['https://a.dev/x', 'http://127.0.0.1:7777/cb']) {
    expect(webAddress(good)).toBe(good)
  }
  for (const bad of [
    'javascript:alert(1)',
    ' JavaScript:alert(1)',
    'java\nscript:alert(1)',
    'data:text/html,x',
    '/path',
    '',
    null,
  ]) {
    expect(webAddress(bad)).toBe(undefined)
  }
})

test('sign-in leaves only for a web address', async () => {
  const { signIn } = await import('./sign-in-actions')
  await signedInTo('https://ci.acme.dev')
  let authorization_url = 'https://id.acme.dev/authorize?state=1'
  globalThis.fetch = async () =>
    Response.json({ authorization_url, state: '1' })
  expect(await signIn('oidc', {})).toBe(false)
  expect(went).toEqual([authorization_url])

  went = []
  authorization_url = '#demo'
  await signIn('oidc', {})
  expect(went).toEqual(['https://ci.acme.dev/login#demo'])

  went = []
  authorization_url = 'javascript:alert(1)'
  const refused = await signIn('oidc', {}).catch((cause) => cause)
  expect(went).toEqual([])
  expect(refused).toBeInstanceOf(Error)
})

test('an install opens on a web address or the iPhone install prompt', async () => {
  const { installAddress } = await import('./build-actions')
  await signedInTo('https://ci.acme.dev')
  let install_url = 'install/artifact/one'
  globalThis.fetch = async () => Response.json({ install_url })
  expect(await installAddress('one')).toBe(
    'https://ci.acme.dev/install/artifact/one',
  )
  install_url = 'itms-services://?action=download-manifest&url=x'
  expect(await installAddress('one')).toBe(install_url)
  install_url = 'javascript:alert(1)'
  await expect(installAddress('one')).rejects.toThrow()
})

test('setup and sources leave through the same check', async () => {
  const screens = new URL('../', import.meta.url)
  for (const file of [
    'data/setup-actions.ts',
    'screens/source.tsx',
    'screens/connect-source.tsx',
  ]) {
    const code = await Bun.file(new URL(file, screens)).text()
    expect(code).toContain('leaveFor(')
    expect(code).not.toContain('location.assign(')
  }
})

test('the launcher gets the token only for the Oore it serves', async () => {
  const { releaseCheck } = await import('./update-requests')
  const sent = []
  globalThis.fetch = async (_, init) => {
    sent.push(new Headers(init.headers).get('authorization'))
    return Response.json({}, { status: 403 })
  }
  await signedInTo('https://ci.acme.dev')
  await releaseCheck(undefined)
  await signedInTo('https://other.dev')
  await releaseCheck(undefined)
  expect(sent).toEqual(['Bearer key', null])
})
