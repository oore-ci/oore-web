import { afterEach, describe, expect, test } from 'bun:test'
import { allHandlers } from './handlers'
import { demoState, resetDemoState } from './state'

afterEach(() => void resetDemoState())

async function ask(method, path, { as = 'owner', body } = {}) {
  const request = new Request(`http://localhost${path}`, {
    method,
    headers: {
      authorization: `Bearer ${demoState.personas.find((each) => each.role === as).token}`,
    },
    body: body && JSON.stringify(body),
  })
  for (const handler of allHandlers) {
    const result = await handler.run({ request: request.clone() })
    if (result?.response) {
      return {
        status: result.response.status,
        body: await result.response.json(),
      }
    }
  }
  throw new Error(`nothing answers ${method} ${path}`)
}

const SHOP = 'proj-demo-001'
const COIN = 'proj-demo-003'
const listed = async (name, scope = 'instance') => {
  const { body } = await ask('GET', '/v1/credentials?apps=true')
  return body.credentials.find(
    (each) => each.name === name && each.scope === scope,
  )
}

describe('stored keys in the demo', () => {
  test('one that is used is deleted only once no app has it', async () => {
    const play = await listed('PLAY_SERVICE_ACCOUNT')
    expect(new Set(play.used_by.map((use) => use.project_id))).toEqual(
      new Set([SHOP, COIN]),
    )
    expect(play.named_in.map((file) => file.path)).toContain(
      '.oore.release.yaml',
    )
    const path = `/v1/credentials/${play.id}`
    const refused = await ask('DELETE', path)
    expect(refused.status).toBe(409)
    expect(refused.body.code).toBe('secret_in_use')

    const one = await ask('POST', `${path}/detach`, {
      body: { project_id: COIN },
    })
    expect(new Set(one.body.removed.map((use) => use.project_id))).toEqual(
      new Set([COIN]),
    )
    expect((await ask('DELETE', path)).status).toBe(409)

    await ask('POST', `${path}/detach`, { body: {} })
    expect(demoState.firebase.has(SHOP)).toBe(false)
    expect((await ask('DELETE', path)).status).toBe(200)
    expect(await listed('PLAY_SERVICE_ACCOUNT')).toBe(undefined)
  })

  test("an app's own key goes with the last use of it", async () => {
    const own = await listed('PLAY_SERVICE_ACCOUNT_2', 'project')
    const stores = `/v1/projects/${SHOP}/stores/google-play`
    const connected = await ask('PUT', stores, {
      body: { credential_id: own.id, package_name: 'build.oore.demo.shop' },
    })
    expect(connected.body.google_play.credential_id).toBe(own.id)
    expect(connected.body.google_play.shared).toBe(false)
    const { body } = await ask('POST', `/v1/credentials/${own.id}/detach`, {
      body: { project_id: SHOP, delete_unused: true },
    })
    expect(body.deleted).toBe(true)
    expect(await listed('PLAY_SERVICE_ACCOUNT_2', 'project')).toBe(undefined)
  })

  test('what uses it follows a new name', async () => {
    const play = await listed('PLAY_SERVICE_ACCOUNT')
    await ask('PATCH', `/v1/credentials/${play.id}`, {
      body: { name: 'TEAM_PLAY' },
    })
    const renamed = await listed('TEAM_PLAY')
    expect(renamed.used_by).toHaveLength(play.used_by.length)
    expect(renamed.updated_by).toBe('Alex Chen')
  })

  test('it cannot belong to one app while another uses it', async () => {
    const { id } = await listed('PLAY_SERVICE_ACCOUNT')
    const body = { project_id: SHOP }
    const path = `/v1/credentials/${id}`
    expect((await ask('PATCH', path, { body })).status).toBe(409)
    await ask('POST', `${path}/detach`, { body: { project_id: COIN } })
    expect((await ask('PATCH', path, { body })).status).toBe(200)
    expect((await listed('PLAY_SERVICE_ACCOUNT', 'project')).project_name).toBe(
      'FlutterShop',
    )
  })

  test('signing files let go of their pipelines', async () => {
    const key = await listed('android-release-keystore', 'project')
    expect(key.used_by).toHaveLength(1)
    const path = `/v1/credentials/${key.id}`
    expect((await ask('DELETE', path)).body.code).toBe('identity_in_use')
    await ask('POST', `${path}/detach`, { body: {} })
    expect((await ask('DELETE', path)).status).toBe(200)
  })

  test('one profile can go and the rest stay', async () => {
    const key = await listed('coin-app-store', 'project')
    const path = `/v1/projects/${COIN}/signing-identities/${key.id}`
    const { body } = await ask('PATCH', path, {
      body: { ios: { profiles: [], keep_bundle_ids: ['com.acme.coin'] } },
    })
    expect(body.identity.profiles.map((each) => each.bundle_id)).toEqual([
      'com.acme.coin',
    ])
  })

  test("a shared key is an admin's, but who runs an app may let go of it", async () => {
    const { id } = await listed('PLAY_SERVICE_ACCOUNT')
    const path = `/v1/credentials/${id}`
    const as = 'developer'
    demoState.projectRoles[SHOP] = Object.fromEntries(
      demoState.personas.map((each) => [each.userId, 'maintainer']),
    )
    expect((await ask('DELETE', path, { as })).status).toBe(403)
    expect((await ask('POST', `${path}/detach`, { as, body: {} })).status).toBe(
      403,
    )
    const own = await ask('POST', `${path}/detach`, {
      as,
      body: { project_id: SHOP },
    })
    expect(own.status).toBe(200)
  })
})
