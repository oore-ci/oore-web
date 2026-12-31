import assert from 'node:assert/strict'
import { afterEach, test } from 'bun:test'

import {
  createDemoState,
  demoState,
  readDemoScenario,
  resetDemoState,
} from './state'
import { buildHandlers } from './handlers/builds'
import { projectHandlers } from './handlers/projects'
import { releaseHandlers } from './handlers/releases'
import { auditLogHandlers } from './handlers/audit-logs'
import { notificationHandlers } from './handlers/notifications'
import { settingsHandlers } from './handlers/settings'
import { signingHandlers } from './handlers/signing'
import { userHandlers } from './handlers/users'

afterEach(() => {
  resetDemoState()
})

function findHandler(handlers, header) {
  const handler = handlers.find((candidate) => candidate.info.header === header)
  assert.ok(handler, `expected handler for ${header}`)
  return handler
}

async function runJsonHandler(handlers, header, url, init) {
  const handler = findHandler(handlers, header)
  const result = await handler.run({ request: new Request(url, init) })
  assert.ok(result?.response, `expected Response from ${header}`)
  return {
    status: result.response.status,
    body: await result.response.json(),
  }
}

test('createDemoState handles empty and setup scenarios without full fixture seeding', () => {
  const emptyState = createDemoState('empty')
  assert.deepEqual(emptyState.projects, [])
  assert.deepEqual(emptyState.pipelines, [])
  assert.deepEqual(emptyState.builds, [])
  assert.equal(emptyState.preferences.runtime_mode, 'local')
  assert.equal(emptyState.setupStatus.state, 'ready')
  assert.equal(emptyState.setupStatus.is_configured, true)
  assert.equal(emptyState.runners.length, 1)

  const setupState = createDemoState('setup')
  assert.deepEqual(setupState.projects, [])
  assert.deepEqual(setupState.pipelines, [])
  assert.deepEqual(setupState.builds, [])
  assert.deepEqual(setupState.runners, [])
  assert.equal(setupState.preferences.runtime_mode, 'local')
  assert.equal(setupState.setupStatus.state, 'bootstrap_pending')
  assert.equal(setupState.setupStatus.setup_mode, true)
  assert.equal(setupState.setupOwnerEmail, null)
})

test('resetDemoState isolates mutations across state stores', () => {
  const initialSecretCount = demoState.secrets.length
  assert.ok(initialSecretCount > 0)

  demoState.testerGroups.set('grp-custom', {
    id: 'grp-custom',
    name: 'Custom group',
    email_count: 1,
    emails: ['qa@example.com'],
    created_at: 1,
    updated_at: 1,
  })
  demoState.appStoreConfigs.set('pip-custom', {
    config: {
      enabled: true,
      destination: 'testflight',
      testflight_groups: [],
      release_notes: [],
      uses_non_exempt_encryption: false,
      submit_for_review: false,
      phased_release: false,
    },
    updated_at: 1,
  })
  demoState.secrets.length = 0
  demoState.releaseFreezes.set('prj-custom', {
    active: true,
    enabled_at: 1,
  })
  demoState.appStoreConnectKeys.push({
    id: 'asc-key-extra',
    name: 'Extra',
    key_id: 'EXTRA12345',
    issuer_id: 'issuer-extra',
    created_at: 1,
    updated_at: 1,
  })
  demoState.notificationPreferences.set('usr-1', [])

  resetDemoState()

  assert.equal(demoState.testerGroups.has('grp-custom'), false)
  assert.equal(demoState.appStoreConfigs.has('pip-custom'), false)
  assert.equal(demoState.secrets.length, initialSecretCount)
  assert.equal(demoState.releaseFreezes.size, 0)
  assert.equal(demoState.appStoreConnectKeys.length, 2)
  assert.equal(demoState.notificationPreferences.size, 0)
})

test('fixed settings, notifications, audit-logs, and setup handlers return valid contracts', async () => {
  // 1. Settings OIDC 404 shape + clientId update persistence
  demoState.oidc.configured = false
  const oidcMissing = await runJsonHandler(
    settingsHandlers,
    'GET */v1/settings/external-access/oidc',
    'http://localhost/v1/settings/external-access/oidc',
  )
  assert.equal(oidcMissing.status, 404)
  assert.equal(oidcMissing.body.code, 'oidc_not_configured')
  assert.ok(oidcMissing.body.error.includes('OIDC'))

  const owner = demoState.personas.find((persona) => persona.role === 'owner')
  assert.ok(owner)
  const oidcSaved = await runJsonHandler(
    settingsHandlers,
    'PUT */v1/settings/external-access/oidc',
    'http://localhost/v1/settings/external-access/oidc',
    {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${owner.token}`,
      },
      body: JSON.stringify({
        issuer_url: 'https://accounts.example.com',
        client_id: 'updated-client-id',
      }),
    },
  )
  assert.equal(oidcSaved.status, 200)
  const oidcRead = await runJsonHandler(
    settingsHandlers,
    'GET */v1/settings/external-access/oidc',
    'http://localhost/v1/settings/external-access/oidc',
  )
  assert.equal(oidcRead.status, 200)
  assert.equal(oidcRead.body.client_id, 'updated-client-id')

  // 2. Notifications 404 { error, code } shape
  const channelMissing = await runJsonHandler(
    notificationHandlers,
    'GET */v1/settings/notification-channels/:id',
    'http://localhost/v1/settings/notification-channels/nonexistent',
  )
  assert.equal(channelMissing.status, 404)
  assert.deepEqual(channelMissing.body, {
    error: 'Channel not found',
    code: 'not_found',
  })

  // 3. Audit logs name resolution and single-pass activity bucketing
  const logsPage = await runJsonHandler(
    auditLogHandlers,
    'GET */v1/audit-logs',
    'http://localhost/v1/audit-logs?limit=10&offset=0',
  )
  assert.equal(logsPage.status, 200)
  assert.ok(logsPage.body.entries.length > 0)
  const withResource = logsPage.body.entries.find(
    (entry) => entry.resource_id && Object.keys(entry.names).length > 0,
  )
  assert.ok(withResource, 'expected resolved resource names on audit entry')

  const activity = await runJsonHandler(
    auditLogHandlers,
    'GET */v1/audit-logs/activity',
    'http://localhost/v1/audit-logs/activity?days=14&utc_offset_minutes=0',
  )
  assert.equal(activity.status, 200)
  assert.equal(activity.body.days.length, 14)
  const daySum = activity.body.days.reduce((sum, day) => sum + day.count, 0)
  assert.equal(daySum, activity.body.total)
})

const asOwner = {
  headers: { Authorization: `Bearer ${demoState.personas[0].token}` },
}

const LISTS = {
  builds: [buildHandlers, 'GET */v1/builds'],
  insights: [buildHandlers, 'GET */v1/builds/insights'],
  projects: [projectHandlers, 'GET */v1/projects'],
  releases: [releaseHandlers, 'GET */v1/releases'],
  signing: [signingHandlers, 'GET */v1/signing/expiring'],
  users: [userHandlers, 'GET */v1/users'],
  vitals: [releaseHandlers, 'GET */v1/store-vitals'],
}

async function listed(name, query = '') {
  const [handlers, header] = LISTS[name]
  const url = `http://localhost${header.slice('GET *'.length)}${query}`
  const { status, body } = await runJsonHandler(handlers, header, url, asOwner)
  assert.equal(status, 200)
  return body
}

test('the solo demo is one app with nothing else to look after', async () => {
  assert.equal(readDemoScenario('?demoScenario=solo'), 'solo')
  const state = resetDemoState('solo')
  assert.equal(state.users.length, 1)
  assert.equal(state.runners.length, 1)
  assert.equal(state.pipelines.length, 1)
  assert.equal(state.preferences.runtime_mode, 'local')
  assert.deepEqual(state.approvalRequests, [])

  assert.equal((await listed('projects')).total, 1)
  assert.equal((await listed('builds')).total, 12)
  assert.equal((await listed('releases')).total, 0)
  assert.deepEqual((await listed('vitals')).apps, [])
  // No older builds are made up beside the twelve.
  const { totals } = await listed('insights', '?days=90')
  assert.equal(totals.finished, 12)
  // The newest build installs on both kinds of phone.
  const files = state.artifacts[state.builds[0].id]
  assert.deepEqual(
    files.map((file) => file.artifact_type),
    ['aab', 'apk', 'ipa'],
  )
})

test('the portfolio demo is 300 apps, listed the way the daemon lists', async () => {
  assert.equal(readDemoScenario('?demoScenario=portfolio'), 'portfolio')
  const again = createDemoState('portfolio')
  const state = resetDemoState('portfolio')
  assert.equal(new Set(state.projects.map((app) => app.name)).size, 300)
  assert.equal(state.users.length, 40)
  assert.equal(state.runners.length, 12)
  const ending = ({ id, status }) => `${id} ${status}`
  assert.deepEqual(state.builds.map(ending), again.builds.map(ending))
  for (const app of state.projects) {
    assert.ok(state.builds.some((build) => build.project_id === app.id))
  }

  // One page never holds every app, however much is asked for.
  const apps = await listed('projects', '?limit=1000')
  assert.equal(apps.projects.length, 200)
  assert.equal(apps.total, 300)
  const rest = await listed('projects', '?limit=200&offset=200')
  assert.equal(rest.projects.length, 100)
  const releases = await listed('releases', '?limit=200')
  assert.equal(releases.releases.length, 200)
  assert.equal(releases.total, 480)
  const builds = await listed('builds', '?limit=50')
  assert.equal(builds.builds.length, 50)
  assert.ok(builds.total > 2000)
  // The daemon names the 50 busiest apps and the 5 worst pipelines.
  const insights = await listed('insights', '?days=90')
  assert.equal(insights.projects.length, 50)
  assert.equal(insights.failing_pipelines.length, 5)
  // A daemon that is asked for all failing pipelines names all.
  const all = await listed('insights', '?days=90&failing_limit=100')
  assert.ok(all.failing_pipelines.length > 5)
  // Every app says how its last finished build went.
  for (const app of [...apps.projects, ...rest.projects]) {
    assert.ok(app.last_build_status && app.last_build_finished_at, app.name)
  }
  // The stores' numbers come whole.
  assert.equal((await listed('vitals')).apps.length, 120)
})

test('the team demo is the four big apps, each doing differently', async () => {
  assert.equal(readDemoScenario('?demoScenario=team'), 'team')
  resetDemoState('team')
  assert.equal((await listed('projects')).total, 4)
  const { apps } = await listed('vitals')
  assert.equal(apps.length, 8)
  assert.equal(apps.filter((app) => app.error).length, 1)
  const over = apps.flatMap((app) =>
    app.vitals.filter((vital) => vital.value >= vital.threshold),
  )
  assert.equal(over.length, 1)
})

test('a person says how many apps, and names them when asked', async () => {
  const { users } = await listed('users')
  const count = (id) => users.find((user) => user.id === id).project_count
  const appsOf = async (id) => {
    const { body } = await runJsonHandler(
      userHandlers,
      'GET */v1/users/:user_id/projects',
      `http://localhost/v1/users/${id}/projects`,
      asOwner,
    )
    return body
  }
  const developer = await appsOf('usr-demo-dev-003')
  assert.equal(developer.all_projects, false)
  assert.equal(developer.projects.length, count('usr-demo-dev-003'))
  const owner = demoState.personas.find((each) => each.role === 'owner')
  assert.equal((await appsOf(owner.userId)).all_projects, true)
  assert.equal(count(owner.userId), demoState.projects.length)
})

test('expiring signing is one list, soonest first', async () => {
  const { signing } = await listed('signing', '?days=3650')
  assert.ok(signing.length > 1)
  const ends = signing.map((each) => each.expires_at)
  assert.deepEqual(
    ends,
    ends.toSorted((one, other) => one - other),
  )
  const soon = await listed('signing')
  assert.ok(soon.signing.length < signing.length)
})

test('Check now says how many apps were read, of one app or of all', async () => {
  const check = (body) =>
    runJsonHandler(
      releaseHandlers,
      'POST */v1/store-vitals/refresh',
      'http://localhost/v1/store-vitals/refresh',
      { ...asOwner, method: 'POST', body: body && JSON.stringify(body) },
    )
  const app = demoState.storeVitals[0].project_id
  const own = demoState.storeVitals.filter((each) => each.project_id === app)
  const one = (await check({ project_id: app })).body.refresh
  assert.equal(one.total, own.length)
  assert.equal(one.read + one.waiting, one.total)
  const all = (await check()).body.refresh
  assert.equal(all.total, demoState.storeVitals.length)
  assert.equal((await check({ project_id: 'nobody' })).status, 404)
})

test('an app is not deleted while a release of it is in progress', async () => {
  const id = 'proj-demo-001'
  const init = {
    method: 'DELETE',
    headers: { Authorization: 'Bearer demo-session-token-owner' },
  }
  const url = `http://localhost/v1/projects/${id}`
  const remove = () =>
    runJsonHandler(
      projectHandlers,
      'DELETE */v1/projects/:project_id',
      url,
      init,
    )
  const refused = await remove()
  assert.equal(refused.status, 409)
  assert.equal(refused.body.code, 'releases_in_progress')
  assert.ok(demoState.projects.some((project) => project.id === id))

  for (const release of demoState.releases) release.state = 'halted'
  assert.equal((await remove()).status, 200)
  assert.ok(!demoState.projects.some((project) => project.id === id))
})
