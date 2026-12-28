import assert from 'node:assert/strict'
import { test } from 'bun:test'

import {
  leading,
  unread,
  agentNeeds,
  approvalNeeds,
  withoutApprovals,
  blockedBuilds,
  blockedNeeds,
  failingNeeds,
  counted,
  feedbackNeeds,
  firebaseNeeds,
  folded,
  HARM,
  healthNeeds,
  ranked,
  refusalNeeds,
  releaseNeeds,
  signingNeeds,
  testflightNeeds,
  unknownNeed,
  pipelineNeeds,
} from './needs'

const NOW = 1_800_000_000
const DAY = 86_400

const build = (over) => ({
  id: 'b1',
  project_id: 'p1',
  status: 'queued',
  queued_at: NOW - 300,
  context: { project_name: 'FlutterShop' },
  ...over,
})

test('only active builds with a block reason are blocked, oldest first', () => {
  const blocked = blockedBuilds([
    build({ id: 'new', runner_policy_block_reason: 'instance_paused' }),
    build({
      id: 'old',
      queued_at: NOW - 900,
      runner_policy_block_reason: 'instance_paused',
    }),
    build({ id: 'free' }),
    build({
      id: 'done',
      status: 'failed',
      runner_policy_block_reason: 'instance_paused',
    }),
  ])
  assert.deepEqual(
    blocked.map((item) => item.id),
    ['old', 'new'],
  )
})

test('a pause is one item for the instance; other blocks are one per app', () => {
  const found = blockedNeeds(
    [
      build({ id: 'a', runner_policy_block_reason: 'instance_paused' }),
      build({ id: 'b', runner_policy_block_reason: 'instance_paused' }),
      build({
        id: 'c',
        project_id: 'p2',
        context: { project_name: 'Admin' },
        runner_policy_block_reason: 'repository_unavailable',
      }),
    ],
    NOW,
  )
  assert.deepEqual(
    found.map((item) => [item.key, item.title, item.meta]),
    [
      ['instance-paused', 'Mac builds are paused', '2 builds waiting'],
      [
        'blocked-p2',
        'Admin builds are blocked',
        "Oore can't check out the source · 1 build waiting",
      ],
    ],
  )
})

test('failing pipelines fold into one item per app', () => {
  const pipeline = (over) => ({
    project_id: 'p1',
    project_name: 'FlutterShop',
    pipeline_name: 'Android',
    current_streak: 3,
    last_failed_build_id: 'b48',
    last_failed_build_number: 48,
    last_failed_at: NOW - 7200,
    ...over,
  })
  const found = failingNeeds({
    projects: [],
    failing_pipelines: [
      pipeline({}),
      pipeline({ pipeline_name: 'iOS', current_streak: 1 }),
      pipeline({ project_id: 'p2', project_name: 'Admin', current_streak: 1 }),
      pipeline({ project_id: 'p3', current_streak: 0 }),
    ],
  })
  assert.deepEqual(
    found.map((item) => [item.title, item.meta]),
    [
      ['FlutterShop builds are failing', '2 pipelines failing'],
      ['Admin builds are failing', 'Android last build failed'],
    ],
  )
})

test('signing reminders turn red in the last week', () => {
  const expiry = (band, days, over) => ({
    key: `id:${band}`,
    projectId: 'p1',
    identityName: 'Release key',
    what: 'Distribution certificate',
    expiresAt: NOW + days * DAY,
    band,
    ...over,
  })
  const found = signingNeeds(
    [expiry('expired', -1), expiry('week', 1), expiry('month', 20)],
    new Map([['p1', 'FlutterShop']]),
    NOW,
  )
  assert.deepEqual(
    found.map((item) => [item.is, item.title]),
    [
      ['bad', 'FlutterShop distribution certificate expired'],
      ['bad', 'FlutterShop distribution certificate expires tomorrow'],
      ['need', 'FlutterShop distribution certificate expires in 20 days'],
    ],
  )

  const folded = signingNeeds(
    [
      expiry('month', 20),
      expiry('month', 21, { what: 'Profile for com.acme.shop' }),
      expiry('month', 21, { what: 'Profile for com.acme.shop.widgets' }),
    ],
    new Map([['p1', 'FlutterShop']]),
    NOW,
  )
  assert.deepEqual(
    folded.map((item) => [item.title, item.meta]),
    [
      [
        'FlutterShop Release key signing expires in 20 days',
        'certificate · 2 profiles',
      ],
    ],
  )
})

test('a TestFlight build two weeks out waits; in its last days it is red', () => {
  const release = {
    id: 'r1',
    project_id: 'p1',
    project_name: 'FlutterShop',
    track: 'Beta testers',
    version_name: '2.4.0',
    version_code: 12,
  }
  const found = testflightNeeds(
    [
      { release, expiresAt: NOW + 10 * DAY, band: 'fortnight' },
      { release, expiresAt: NOW + 2 * DAY, band: 'days' },
    ],
    NOW,
  )
  assert.deepEqual(
    found.map((item) => [item.is, item.title]),
    [
      ['need', 'FlutterShop TestFlight 2.4.0 (12) expires in 10 days'],
      ['bad', 'FlutterShop TestFlight 2.4.0 (12) expires in 2 days'],
    ],
  )
})

test('tester notes group by build and quote the newest', () => {
  const note = (id, at, message) => ({
    project_id: 'p1',
    project_name: 'FlutterShop',
    build_number: 146,
    feedback: { id, build_id: 'b146', created_at: at, message },
  })
  const found = feedbackNeeds(
    [
      note('f1', NOW - 3600, 'Older'),
      note('f2', NOW - 60, 'Crash on checkout'),
    ],
    NOW,
  )
  assert.deepEqual(
    found.map((item) => [item.title, item.meta]),
    [['FlutterShop #146 has 2 tester notes', 'Crash on checkout']],
  )
})

test('only approvals from the inbox need you, and broken things rank first', () => {
  const approvals = approvalNeeds(
    [
      {
        id: 'approval:b144',
        kind: 'approval',
        title: 'Build #144 waits for your approval',
        detail: 'v2.4.0',
        project_id: 'p1',
        project_name: 'FlutterShop',
        build_id: 'b144',
        at: NOW - 240,
      },
      {
        id: 'failed:b48',
        kind: 'failed_build',
        title: 'Build #48 failed',
        detail: '',
        project_id: 'p1',
        project_name: 'FlutterShop',
        build_id: 'b48',
        at: NOW - 240,
      },
    ],
    NOW,
  )
  assert.deepEqual(
    approvals.map((item) => [item.title, item.meta]),
    [['FlutterShop build #144 waits for your approval', 'v2.4.0']],
  )
  const order = ranked([
    ...approvals,
    { key: 'x', harm: HARM.failing, is: 'bad', title: 'Broken' },
  ])
  assert.deepEqual(
    order.map((item) => item.is),
    ['bad', 'need'],
  )
})

test('an agent call needs you only while it waits and you may decide', () => {
  const request = (over) => ({
    id: 'a1',
    status: 'pending',
    can_decide: true,
    summary: 'Raise a store release to 50%',
    token_name: 'Release automation',
    project_id: 'p1',
    project_name: 'FlutterShop',
    created_at: NOW - 360,
    expires_at: NOW + 540,
    ...over,
  })
  const needs = agentNeeds(
    [
      request({}),
      request({ id: 'a2', can_decide: false }),
      request({ id: 'a3', status: 'approved' }),
    ],
    NOW,
  )
  assert.deepEqual(
    needs.map((need) => [need.title, need.meta, need.href]),
    [
      [
        'Release automation asks to raise a store release to 50%',
        '9m left to answer',
        '/approvals/a1',
      ],
    ],
  )
})

test('only a note can be put away, never something broken', () => {
  const need = (key, note) => ({
    key,
    is: 'need',
    title: key,
    verb: 'Open',
    note,
  })
  const found = [need('certificate'), need('old', 'n1'), need('new', 'n2')]
  assert.deepEqual(
    unread(found, ['n1', 'certificate']).map((each) => each.key),
    ['certificate', 'new'],
  )
})

test('a list that is cut short still says what runs out', () => {
  const need = (key, expires) => ({ key, expires })
  const every = [need('a'), need('b'), need('c'), need('d', true)]
  assert.deepEqual(
    leading(every, 2).map((each) => each.key),
    ['a', 'b', 'd'],
  )
})

const failing = (at, over) => ({
  pipeline_id: `l${at}`,
  pipeline_name: 'CI',
  project_id: `p${at}`,
  project_name: `App ${at}`,
  current_streak: 2,
  last_failed_build_id: `b${at}`,
  last_failed_at: NOW - at * 60,
  ...over,
})
const app = (at, last_status) => ({
  project_id: `p${at}`,
  project_name: `App ${at}`,
  last_status,
  last_finished_at: NOW - at * 60,
})

test('five failing pipelines may not be all, and the list says so', () => {
  const failing_pipelines = [1, 2, 3, 4, 5].map((at) => failing(at))
  const projects = [app(1, 'failed'), app(6, 'timed_out'), app(7, 'succeeded')]
  const rows = folded(failingNeeds({ failing_pipelines, projects }), NOW)
  assert.deepEqual(
    rows.map((row) => [row.title, row.meta, row.href]),
    [
      [
        'Several apps have failing builds',
        'App 1, App 2 and others',
        '/builds?show=failed',
      ],
    ],
  )

  const oneApp = failing_pipelines.map((each) => ({
    ...each,
    project_id: 'p1',
  }))
  assert.deepEqual(
    folded(failingNeeds({ failing_pipelines: oneApp, projects }), NOW).map(
      (row) => row.title,
    ),
    [
      'App 1 builds are failing',
      'App 6 builds are failing',
      'Other builds may be failing',
    ],
  )

  // The fifth passes again, and the worst come first: nothing is left out.
  failing_pipelines[4] = failing(5, { current_streak: 0 })
  assert.deepEqual(
    folded(failingNeeds({ failing_pipelines, projects }), NOW).map(
      (row) => row.title,
    ),
    ['4 apps have failing builds'],
  )
})

const store = (at, over) => ({
  project_id: `p${at}`,
  project_name: `App ${at}`,
  store: 'google_play',
  app_identifier: 'com.acme',
  refreshed_at: NOW - 3600,
  issues: [],
  vitals: [
    {
      kind: 'crash_rate',
      value: 0.0122,
      unit: 'ratio',
      threshold: 0.0109,
      points: [],
    },
    {
      kind: 'anr_rate',
      value: 0.002,
      unit: 'ratio',
      threshold: 0.0047,
      points: [],
    },
  ],
  ...over,
})

test('a store limit names only the number over it, and each store its own', () => {
  const [play, apple] = healthNeeds([
    store(1),
    store(1, { store: 'app_store' }),
  ])
  assert.equal(play.title, 'App 1 is over the crash limit')
  assert.equal(play.meta, 'Google Play · Crashes 1.22%, limit 1.09%')
  assert.notEqual(play.key, apple.key)
})

const said = (code) => ({
  reading: false,
  checked_at: NOW,
  problem: { code, message: 'This account has no access', detail: '403' },
})

test('a refused account is told at once, and one key is one row', () => {
  const refused = (at, over) =>
    store(at, { status: said('no_access'), refreshed_at: null, ...over })
  const lately = { refreshed_at: NOW - 3600 }
  const [first] = refusalNeeds([refused(1, lately), store(2)], NOW)
  assert.equal(first.title, 'App 1 cannot be read on Google Play')
  assert.equal(first.meta, 'This account has no access')
  assert.equal(first.href, '/apps/p1?tab=releases')
  // A store that is down for an hour is nobody's work.
  const down = { ...lately, status: said('unavailable') }
  assert.deepEqual(refusalNeeds([store(1, down)], NOW), [])
  const some = refusalNeeds(
    [1, 2, 3].map((at) => refused(at)),
    NOW,
  )
  assert.equal(folded(some, NOW).length, 3)
  const many = refusalNeeds(
    [1, 2, 3, 4].map((at) => refused(at)),
    NOW,
  )
  assert.deepEqual(
    folded(many, NOW).map((row) => [row.title, row.href, row.is]),
    [
      [
        'Google Play refuses 4 apps',
        '/health?tab=crashes&show=unreadable',
        'need',
      ],
    ],
  )
})

test('an app that Firebase refuses on both phones is one row', () => {
  const read = (platform, project_id = 'p1') => ({
    platform,
    project_id,
    project_name: 'Shop',
    app_id: platform,
    status: said('no_access'),
  })
  const found = firebaseNeeds([read('android'), read('ios')], NOW)
  assert.deepEqual(
    found.map((need) => [need.title, need.href]),
    [['Shop cannot be read on Firebase', '/apps/p1?tab=health']],
  )
})

test('one certificate that ends for many apps is one row', () => {
  const expiring = [1, 2, 3, 4].map((at) => ({
    key: `i${at}`,
    projectId: `p${at}`,
    identityName: 'Acme',
    what: 'Distribution certificate',
    expiresAt: NOW + 6 * DAY,
    band: 'week',
  }))
  const found = signingNeeds(expiring, new Map(), NOW)
  assert.equal(folded(found.slice(1), NOW).length, 3)
  const [row, ...rest] = folded(found, NOW)
  assert.deepEqual(rest, [])
  assert.equal(row.title, 'Certificate expires in 6 days, 4 apps')
  assert.equal(row.harm, HARM.ending)
  assert.equal(row.expires, true)
})

test('what does the most harm stands first, then the newest', () => {
  const need = (key, harm, at) => ({ key, harm, at, is: 'bad' })
  assert.deepEqual(
    ranked([
      need('note', HARM.later, NOW),
      need('no runner', HARM.failing),
      need('old failure', HARM.failing, NOW - 900),
      need('new failure', HARM.failing, NOW - 5),
      need('crashes', HARM.limit),
      need('halted yesterday', HARM.stopped, NOW - DAY),
    ]).map((each) => each.key),
    [
      'halted yesterday',
      'crashes',
      'new failure',
      'old failure',
      'no runner',
      'note',
    ],
  )
})

test('a halted release is the first kind of harm', () => {
  const [need] = releaseNeeds(
    [
      {
        id: 'r',
        state: 'halted',
        store: 'google_play',
        track: 'production',
        project_id: 'p1',
        project_name: 'App',
        version_name: '1.0',
        rollout_fraction: 0.2,
        updated_at: NOW,
      },
    ],
    NOW,
  )
  assert.equal(need.harm, HARM.stopped)
})

test('what did not load is said first and not counted', () => {
  assert.deepEqual(unknownNeed([]), [])
  const titles = [
    ['releases'],
    ['releases', 'store health'],
    ['releases', 'store health', 'signing'],
    ['build results', 'releases', 'store health', 'signing'],
  ].map((sources) => unknownNeed(sources)[0].title)
  assert.deepEqual(titles, [
    'Releases did not load',
    'Releases and store health did not load',
    'Releases, store health and signing did not load',
    'Build results, releases and 2 more did not load',
  ])
  assert.equal(counted([...unknownNeed(['releases']), { key: 'a' }]), 1)
})

test('a daemon that names every failing pipeline leaves nothing open', () => {
  const failing = (count) => ({
    projects: [
      {
        project_id: 'left out',
        project_name: 'Left out',
        last_status: 'failed',
        last_finished_at: NOW,
      },
    ],
    failing_pipelines: Array.from({ length: count }, (_, at) => ({
      project_id: `p${at}`,
      project_name: `App ${at}`,
      pipeline_name: 'CI',
      current_streak: 2,
      last_failed_build_id: `b${at}`,
      last_failed_at: NOW - at,
    })),
  })
  const keys = (count, most) =>
    failingNeeds(failing(count), most).map((need) => need.key)
  // Five from an older daemon may be the first five of many.
  assert.equal(keys(5).at(-1), 'failing-more')
  assert.ok(keys(5).includes('failing-left out'))
  // Five from one that was asked for a hundred are all there are.
  assert.equal(keys(5, 100).length, 5)
  assert.equal(keys(100, 100).at(-1), 'failing-more')
})

test('signing a pipeline keeps itself is replaced in the app’s library too', () => {
  const file = (over) => ({
    key: 'k',
    projectId: 'p1',
    appName: 'Pay',
    identityName: 'Release',
    what: 'Distribution certificate',
    expiresAt: NOW + 20 * DAY,
    band: 'month',
    ...over,
  })
  const found = signingNeeds(
    [
      file({}),
      file({ pipelineId: 'l1' }),
      file({ pipelineId: 'l1', what: 'Profile for com.pay' }),
    ],
    new Map(),
    NOW,
  )
  assert.deepEqual(
    found.map((need) => [need.title, need.href]),
    [
      [
        'Pay distribution certificate expires in 20 days',
        '/apps/p1?tab=settings&part=signing',
      ],
      [
        'Pay Release signing expires in 20 days',
        '/apps/p1?tab=settings&part=signing',
      ],
    ],
  )
})

test('Home leaves approvals to the bell and their own page', () => {
  const keys = ['approval-b1', 'agent-r1', 'failing-p1', 'unknown']
  const left = withoutApprovals(keys.map((key) => ({ key })))
  assert.deepEqual(
    left.map((need) => need.key),
    ['failing-p1', 'unknown'],
  )
})

test('a pipeline whose file is gone says so, and leads to its settings', () => {
  const pipeline = {
    id: 'p1',
    project_id: 'a1',
    name: 'iOS Release',
    enabled: true,
    workflow: 'store',
    config_path: '.oore.yaml',
    health: { state: 'file_missing', branch: 'main' },
  }
  const [need] = pipelineNeeds([pipeline])
  assert.equal(need.title, 'iOS Release cannot build')
  assert.equal(need.meta, '.oore.yaml is not on main')
  assert.equal(need.href, '/apps/a1/pipelines/p1?tab=settings')
  assert.deepEqual(pipelineNeeds([{ ...pipeline, enabled: false }]), [])
})
