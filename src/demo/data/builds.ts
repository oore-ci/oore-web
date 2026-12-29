import {
  BUILD_IDS,
  PIPELINE_IDS,
  PROJECT_IDS,
  RUNNER_IDS,
  USER_IDS,
  ago,
  known,
} from '../seed'
import type { Build, BuildEvent } from '@oore/client/models'

type StepResult = NonNullable<Build['step_results']>[number]
type StepStatus = StepResult['status']

const PIPE_PROJECT = new Map<string, string>([
  [PIPELINE_IDS.shopAndroid, PROJECT_IDS.flutterShop],
  [PIPELINE_IDS.shopIos, PROJECT_IDS.flutterShop],
  [PIPELINE_IDS.adminAndroid, PROJECT_IDS.internalAdmin],
  [PIPELINE_IDS.paymentsAll, PROJECT_IDS.nativePayments],
  [PIPELINE_IDS.notesAndroid, PROJECT_IDS.fieldNotes],
])

function step(
  name: string,
  start: number,
  end: number,
  status: StepStatus = 'succeeded',
  exitCode = status === 'succeeded' ? 0 : status === 'failed' ? 1 : undefined,
): StepResult {
  return {
    name,
    status,
    exit_code: exitCode,
    started_at: ago(start),
    finished_at: ago(end),
    duration_ms: (start - end) * 1000,
  }
}

const STEP_STATUSES = known<StepStatus>('succeeded', 'failed', 'timed_out')

function parseSteps(spec: string): Array<StepResult> {
  return spec.split(',').map((entry) => {
    const [name, range, rawStatus, rawExit] = entry.split(':')
    const [start, end] = range.split('-').map(Number)
    const status = (rawStatus && STEP_STATUSES.get(rawStatus)) || 'succeeded'
    return step(name, start, end, status, rawExit ? Number(rawExit) : undefined)
  })
}

const B = BUILD_IDS
const P = PIPELINE_IDS
const R = RUNNER_IDS
const SHOP_CL =
  'Faster checkout, clearer payment errors, and fixes for saved delivery addresses.'

const EXTRA = new Map<string, Partial<Build>>([
  [B.notesFirst, { commit_title: 'Bump react-native to 0.89' }],
  [B.notesSecond, { commit_title: 'Attach photos to a visit' }],
  [
    B.running1,
    {
      step_results: parseSteps(
        'checkout:180-176,vm-start:176-150,pre_build-1:150-120,pre_build-2:120-60',
      ),
    },
  ],
  [
    B.running2,
    {
      workflow: 'release',
      trigger_type: 'manual',
      trigger_token_id: 'token-demo-003',
      trigger_token_name: 'Local CLI',
      changelog: 'Adds receipt sharing and improves payment retry messaging.',
      step_results: parseSteps('flutter analyze:90-31'),
    },
  ],
  [B.finishing, { step_results: parseSteps('flutter pub get:215-181') }],
  [
    B.queued1,
    { changelog: 'Adds wishlist sharing and smoother cart updates.' },
  ],
  [
    B.awaitingApproval1,
    {
      approval: { state: 'pending', requested_at: ago(240), can_decide: true },
    },
  ],
  [
    B.rehearsalFailed,
    {
      workflow: 'release',
      trigger_type: 'manual',
      version_name: '3.3.0',
      version_code: 48,
      commit_title: 'Receipt sharing',
      commit_author: 'Priya Shah',
      changelog: 'Receipt sharing and clearer payment retries.',
      store_notes: '• Share receipts from the order screen',
      config_snapshot: { rehearsal: true, workflow: 'release' },
      rehearsal: true,
      step_results: parseSteps(
        'build-android:1500-1080,build-ios:1080-420,artifacts:425-420,rehearse-play:420-380,rehearse-app-store:380-300:failed',
      ),
    },
  ],
  [
    B.rehearsalPassed,
    {
      trigger_type: 'manual',
      version_name: '2.5.0',
      version_code: 144,
      commit_title: 'Order tracking map',
      commit_author: 'Mina Patel',
      changelog: 'Order tracking map.',
      config_snapshot: { rehearsal: true },
      rehearsal: true,
      step_results: parseSteps(
        'build-android:6000-5580,artifacts:5585-5580,rehearse-play:5580-5540',
      ),
    },
  ],
  [
    B.succeeded8,
    {
      changelog: 'Fixes the checkout total on iPad.',
      store_notes:
        '• The checkout total is right on iPad again\n• Faster loading of your order history',
      step_results: parseSteps(
        'checkout:1200-1195,vm-start:1195-1166,pre_build-1:1166-1130,build-1:1130-330,artifacts:330-310,publish-app-store:310-240',
      ),
    },
  ],
  [
    B.succeeded7,
    {
      changelog: 'Order tracking on the home screen and smaller app size.',
      step_results: parseSteps(
        'checkout:5340-5336,vm-start:5336-5310,pre_build-1:5310-5279,pre_build-2:5279-5221,build-1:5221-4840,artifacts:4840-4826,publish-play:4826-4800',
      ),
    },
  ],
  [
    B.succeeded1,
    {
      version_name: '2.4.0',
      changelog: SHOP_CL,
      step_results: parseSteps(
        'checkout:7500-7496,vm-start:7496-7470,pre_build-1:7470-7441,pre_build-2:7441-7380,build-1:7380-7058,artifacts:7058-7044,publish-play:7044-7020',
      ),
    },
  ],
  [
    B.succeeded2,
    {
      step_results: parseSteps(
        'flutter pub get:14400-14340,flutter build apk --debug:14340-14160',
      ),
    },
  ],
  [
    B.succeeded3,
    {
      trigger_type: 'manual',
      changelog: SHOP_CL,
      step_results: parseSteps(
        'checkout:28800-28795,vm-start:28795-28767,pre_build-1:28767-28729,build-1:28729-28308,artifacts:28308-28290,publish-app-store:28290-28260',
      ),
    },
  ],
  [
    B.failedPublish1,
    {
      step_results: parseSteps(
        'checkout:6800-6790,vm-start:6790-6765,pre_build-1:6765-6735,pre_build-2:6735-6678,build-1:6678-6220,artifacts:6220-6200,publish-play:6200-6190:failed',
      ),
    },
  ],
  [
    B.failed1,
    {
      workflow: 'adhoc',
      step_results: parseSteps(
        'flutter pub get:43200-43140,flutter test:43140-43080:failed',
      ),
    },
  ],
  [
    B.failed2,
    {
      exit_code: 2,
      step_results: parseSteps(
        'flutter pub get:57600-57540,flutter build apk --debug:57540-57300:failed:2',
      ),
    },
  ],
  [
    B.deviceTestsFailed,
    {
      commit_title: 'Share receipts from the payment sheet',
      commit_author: 'Mina Patel',
      step_results: parseSteps(
        'Get packages:5400-5370,Unit tests:5370-5358,UI tests (iOS):5358-5190,UI tests (Android):5190-4980:failed',
      ),
    },
  ],
  [
    B.canceled1,
    {
      trigger_type: 'manual',
      step_results: parseSteps('flutter pub get:72000-71940'),
    },
  ],
  [
    B.timedOut1,
    {
      config_snapshot: { timeout_secs: 1800, workflow: 'release' },
      workflow: 'release',
      step_results: parseSteps(
        'flutter pub get:86400-86340,flutter analyze:86340-86280,flutter build apk --release:86280-84480:timed_out',
      ),
    },
  ],
  [
    B.succeeded6,
    {
      workflow: 'release',
      trigger_type: 'manual',
      changelog:
        'Adds saved payment methods, improves receipt sharing, and refreshes retry guidance.',
      step_results: parseSteps(
        'flutter analyze:172500-172440,Android release:172440-172080,iOS release:172080-171540',
      ),
    },
  ],
])

const BUILD_STATUSES = new Map<string, Build['status']>([
  ['running', 'running'],
  ['queued', 'queued'],
  ['succeeded', 'succeeded'],
  ['failed', 'failed'],
  ['canceled', 'canceled'],
  ['timed_out', 'timed_out'],
])

// id|pipeline|num|status|sha|queued,started,finished,updated|runner|branch|actor|event|ref
const BUILD_ROWS = `
${B.running1}|${P.shopAndroid}|147|running|a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0|300,180,,30|${R.macStudio}|main|mina-patel|push|refs/heads/main
${B.running2}|${P.paymentsAll}|49|running|f0e1d2c3b4a5f6e7d8c9b0a1f2e3d4c5b6a7f8e9|120,90,,15|${R.macMini}|main|demo+developer@oore.build||
${B.finishing}|${P.adminAndroid}|91|running|b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3|230,215,,5|${R.linuxBuilder}|develop|priya-shah|push|refs/heads/develop
${B.queued1}|${P.shopIos}|149|queued|a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0|60||main|Jordan Kim|push|refs/heads/main
${B.awaitingApproval1}|${P.shopIos}|148|queued|c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3|240|||Mona Lisa|tag_push|v2.5.2
${B.rehearsalFailed}|${P.paymentsAll}|48|failed|a9b8c7d6e5f4a3b2c1d0e9f8a7b6c5d4e3f2a1b0|1560,1500,300|${R.macMini}|release/3.3.0|demo+developer@oore.build||
${B.rehearsalPassed}|${P.shopAndroid}|144|succeeded|b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0|6060,6000,5540|${R.macStudio}|main|demo+owner@oore.build||
${B.succeeded8}|${P.shopIos}|146|succeeded|f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5|1260,1200,240|${R.macStudio}|||tag_push|v2.5.1
${B.succeeded7}|${P.shopAndroid}|145|succeeded|e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4|5400,5340,4800|${R.macStudio}|main||push|refs/heads/main
${B.succeeded1}|${P.shopAndroid}|141|succeeded|b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1|7560,7500,7020|${R.macStudio}|main|octocat|push|refs/heads/main
${B.succeeded2}|${P.adminAndroid}|89|succeeded|c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2|14460,14400,14160|${R.linuxBuilder}|develop|priya-shah|push|
${B.notesSecond}|${P.notesAndroid}|2|succeeded|0a1b2c3d4e5f60718293a4b5c6d7e8f901234567|18060,18000,17580|${R.macStudio}|main|mina-patel|push|refs/heads/main
${B.succeeded3}|${P.shopIos}|140|succeeded|d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3|28860,28800,28260|${R.macStudio}|main|demo+owner@oore.build||
${B.failedPublish1}|${P.shopAndroid}|143|failed|b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6|6820,6800,6190|${R.macStudio}|main|mina-patel|push|refs/heads/main
${B.failed1}|${P.paymentsAll}|46|failed|e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4|43260,43200,43080|${R.macStudio}|feature/stripe-v3|jordan-kim|push|
${B.failed2}|${P.adminAndroid}|88|failed|f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5|57660,57600,57300|${R.linuxBuilder}|develop|octocat|push|
${B.deviceTestsFailed}|${P.paymentsAll}|47|failed|c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3|5430,5400,4980|${R.macStudio}|feature/receipt-sharing|mina-patel|pull_request|
${B.canceled1}|${P.shopAndroid}|139|canceled|a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6|72060,72000,71880|${R.macStudio}|release/1.5.0|demo+admin@oore.build||
${B.timedOut1}|${P.paymentsAll}|45|timed_out|b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7|86460,86400,84480|${R.macMini}|main|priya-shah|push|
${B.succeeded4}|${P.shopAndroid}|138|succeeded|c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8|100800,100740,100260|${R.macStudio}|main|mina-patel|push|
${B.succeeded5}|${P.adminAndroid}|87|succeeded|d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9|115200,115140,114900|${R.linuxBuilder}|develop|jordan-kim|push|
${B.notesFirst}|${P.notesAndroid}|1|succeeded|1b2c3d4e5f60718293a4b5c6d7e8f9012345678a|170060,170000,169500|${R.macStudio}|main|mina-patel|push|refs/heads/main
${B.succeeded6}|${P.paymentsAll}|44|succeeded|e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0|172560,172500,171540|${R.macStudio}|release/3.2.0|demo+developer@oore.build||
`
  .trim()
  .split('\n')

export const demoBuilds: Array<Build> = BUILD_ROWS.map((line) => {
  const [
    id,
    pipelineId,
    num,
    rawStatus,
    sha,
    times,
    runner,
    branch,
    actor,
    event,
    ref,
  ] = line.split('|')
  const [q, s, f, u] = times.split(',').map((n) => (n ? Number(n) : undefined))
  const status = BUILD_STATUSES.get(rawStatus) ?? 'succeeded'
  const queued = q ?? 0
  const item: Build = {
    id,
    project_id: PIPE_PROJECT.get(pipelineId) ?? PROJECT_IDS.flutterShop,
    pipeline_id: pipelineId,
    build_number: Number(num),
    status,
    trigger_type: 'webhook',
    commit_sha: sha,
    config_snapshot: {},
    exit_code: status === 'succeeded' ? 0 : status === 'failed' ? 1 : undefined,
    queued_at: ago(queued),
    created_at: ago(queued),
    updated_at: ago(u ?? f ?? queued),
    ...EXTRA.get(id),
  }
  if (s !== undefined) item.started_at = ago(s)
  if (f !== undefined) item.finished_at = ago(f)
  if (runner) item.runner_id = runner
  if (branch) item.branch = branch
  if (actor) item.trigger_actor = actor
  if (event) item.trigger_event = event
  if (ref) item.trigger_ref = ref
  return item
})

type HistoryStep = readonly [name: string, seconds: number]

const GRADLE_STEPS: ReadonlyArray<HistoryStep> = [
  ['checkout', 4],
  ['vm-start', 26],
  ['pre_build-1', 30],
  ['pre_build-2', 58],
  ['build-1', 330],
  ['artifacts', 14],
  ['publish-play', 25],
]
const XCODE_STEPS: ReadonlyArray<HistoryStep> = [
  ['checkout', 5],
  ['vm-start', 28],
  ['pre_build-1', 37],
  ['build-1', 640],
  ['artifacts', 18],
  ['publish-app-store', 55],
]
const DEBUG_STEPS: ReadonlyArray<HistoryStep> = [
  ['flutter pub get', 35],
  ['flutter build apk --debug', 230],
]
const PAYMENT_STEPS: ReadonlyArray<HistoryStep> = [
  ['flutter analyze', 60],
  ['Android release', 350],
  ['iOS release', 520],
]

interface History {
  pipelineId: string
  branch: string
  /** The newest number; an app's pipelines share one count. */
  first: number
  every: number
  steps: ReadonlyArray<HistoryStep>
  /** Which builds failed, and at which step. */
  failed: ReadonlyMap<number, number>
  /** Which builds a newer push replaced. */
  replaced: ReadonlySet<number>
}

const HISTORY: ReadonlyArray<History> = [
  {
    pipelineId: P.shopAndroid,
    branch: 'main',
    first: 137,
    every: 2,
    steps: GRADLE_STEPS,
    failed: new Map([
      [6, 4],
      [7, 4],
      [17, 3],
    ]),
    replaced: new Set([11]),
  },
  {
    pipelineId: P.adminAndroid,
    branch: 'develop',
    first: 86,
    every: 1,
    steps: DEBUG_STEPS,
    failed: new Map([[14, 1]]),
    replaced: new Set([3, 19]),
  },
  {
    pipelineId: P.paymentsAll,
    branch: 'main',
    first: 43,
    every: 1,
    steps: PAYMENT_STEPS,
    failed: new Map([
      [0, 2],
      [4, 0],
      [9, 2],
      [10, 2],
      [16, 1],
    ]),
    replaced: new Set([13]),
  },
  {
    pipelineId: P.shopIos,
    branch: 'main',
    first: 136,
    every: 2,
    steps: XCODE_STEPS,
    failed: new Map([
      [2, 3],
      [12, 5],
    ]),
    replaced: new Set([5, 18]),
  },
]
const ACTORS = ['octocat', 'mina-patel', 'jordan-kim', 'priya-shah']

function historyTrigger(
  index: number,
): Pick<Build, 'trigger_actor' | 'trigger_event' | 'trigger_type'> {
  if (index % 8 === 6)
    return { trigger_type: 'schedule', trigger_event: 'schedule' }
  if (index % 8 === 3) {
    return {
      trigger_type: 'manual',
      trigger_actor: 'demo+developer@oore.build',
    }
  }
  return {
    trigger_type: 'webhook',
    trigger_event: index % 4 === 1 ? 'pull_request' : 'push',
    trigger_actor: ACTORS[index % ACTORS.length],
  }
}

const HISTORY_STARTS = 52 * 3600
const HISTORY_EVERY = 14_400
/** Builds take a little more or less time each, the same on every load. */
const jitter = (seed: number, seconds: number) =>
  Math.round(seconds * (0.88 + ((seed * 37) % 25) / 100))

for (const [at, history] of HISTORY.entries()) {
  for (let i = 0; i < 24; i += 1) {
    const age = HISTORY_STARTS + i * HISTORY_EVERY + at * 1900
    const failedAt = history.failed.get(i)
    const replaced = history.replaced.has(i)
    const status = replaced
      ? 'canceled'
      : failedAt === undefined
        ? 'succeeded'
        : 'failed'
    const ran = history.steps.slice(
      0,
      replaced ? 2 : failedAt === undefined ? undefined : failedAt + 1,
    )
    let stepAge = age - 60
    const results = ran.map(([name, seconds], si) => {
      const started = stepAge
      stepAge -= jitter(i * 3 + si + at, seconds)
      const how =
        si < ran.length - 1 || status === 'succeeded'
          ? 'succeeded'
          : replaced
            ? 'canceled'
            : 'failed'
      return step(name, started, stepAge, how)
    })
    demoBuilds.push({
      id: `build-demo-history-${at + 1}-${String(i + 1).padStart(2, '0')}`,
      project_id:
        PIPE_PROJECT.get(history.pipelineId) ?? PROJECT_IDS.flutterShop,
      pipeline_id: history.pipelineId,
      build_number: history.first - i * history.every,
      status,
      ...historyTrigger(i),
      trigger_ref: `refs/heads/${history.branch}`,
      commit_sha: Array.from({ length: 5 }, (_, part) =>
        (((at * 24 + i + 1) * 2_654_435_761 * (part + 1)) % 4_294_967_296)
          .toString(16)
          .padStart(8, '0'),
      ).join(''),
      branch: history.branch,
      workflow:
        history.pipelineId === P.paymentsAll
          ? i % 3 === 1
            ? 'adhoc'
            : 'release'
          : undefined,
      changelog:
        i % 3 === 0
          ? 'Routine stability improvements and dependency updates.'
          : undefined,
      config_snapshot: {},
      runner_id: i % 2 === 0 ? R.macStudio : R.macMini,
      exit_code:
        status === 'succeeded' ? 0 : status === 'failed' ? 1 : undefined,
      step_results: results,
      queued_at: ago(age),
      started_at: ago(age - 60),
      finished_at: ago(stepAge),
      created_at: ago(age),
      updated_at: ago(stepAge),
    })
  }
}

const COMMIT_TITLES = [
  'Fix saved addresses on checkout',
  'Add order tracking map',
  'Bump flutter_stripe to 11.2',
  'Cache product images offline',
  'Show delivery slots in local time',
  'Fix crash when the cart is empty',
  'Add Hindi translations',
  'Speed up the home feed',
  'Retry payments after a timeout',
  'Tidy up the settings screen',
  'Support dark mode in receipts',
  'Fix login on Android 15',
]
const AUTHORS = new Map([
  ['octocat', 'Mona Lisa'],
  ['mina-patel', 'Mina Patel'],
  ['jordan-kim', 'Jordan Kim'],
  ['priya-shah', 'Priya Shah'],
])
/** The version each app was at from a build on, the newest first. */
const VERSIONS = new Map<string, Array<[from: number, name: string]>>([
  [
    PROJECT_IDS.flutterShop,
    [
      [147, '2.5.2'],
      [146, '2.5.1'],
      [144, '2.5.0'],
      [141, '2.4.0'],
      [0, '2.3.1'],
    ],
  ],
  [
    PROJECT_IDS.internalAdmin,
    [
      [89, '1.8.2'],
      [0, '1.8.1'],
    ],
  ],
  [
    PROJECT_IDS.nativePayments,
    [
      [45, '3.3.0'],
      [0, '3.2.0'],
    ],
  ],
])
const versionAt = (build: Build) =>
  VERSIONS.get(build.project_id)?.find(
    ([from]) => build.build_number >= from,
  )?.[1] ?? '1.0.0'

for (const item of demoBuilds) {
  if (item.started_at) {
    item.commit_title ??=
      COMMIT_TITLES[item.build_number % COMMIT_TITLES.length]
    item.commit_author ??= AUTHORS.get(item.trigger_actor ?? '') ?? 'Mina Patel'
    item.version_name ??= versionAt(item)
    item.version_code ??= item.build_number
  }
  if (item.status === 'canceled' && item.id.startsWith('build-demo-history')) {
    const newer = demoBuilds.findLast(
      (c) =>
        c.pipeline_id === item.pipeline_id && c.created_at > item.created_at,
    )
    if (newer)
      item.superseded_by = { id: newer.id, build_number: newer.build_number }
  }
}

const ev = (build_id: string, spec: string): Array<BuildEvent> =>
  spec
    .trim()
    .split('\n')
    .map((line) => {
      const [id, to, createdAgo, from, actor, reason] = line.split('|')
      const item: BuildEvent = {
        id,
        build_id,
        to_status: BUILD_STATUSES.get(to) ?? 'queued',
        created_at: ago(Number(createdAgo)),
      }
      if (from) item.from_status = BUILD_STATUSES.get(from)
      if (actor) item.actor = actor
      if (reason) item.reason = reason
      return item
    })

export const demoBuildEvents = {
  [B.awaitingApproval1]: ev(
    B.awaitingApproval1,
    `evt-approval-001|queued|240||octocat|webhook: tag_push; waiting for approval`,
  ),
  [B.running1]: ev(
    B.running1,
    `evt-001|queued|300
evt-002|running|180|queued|scheduler`,
  ),
  [B.succeeded1]: ev(
    B.succeeded1,
    `evt-010|queued|7560
evt-011|running|7500|queued|scheduler
evt-012|succeeded|7020|running`,
  ),
  [B.failed1]: ev(
    B.failed1,
    `evt-020|queued|43260
evt-021|running|43200|queued|scheduler
evt-022|failed|43080|running||flutter test exited with code 1`,
  ),
  [B.canceled1]: ev(
    B.canceled1,
    `evt-030|queued|72060
evt-031|running|72000|queued|scheduler
evt-032|canceled|71880|running|${USER_IDS.admin}|Canceled by user`,
  ),
} satisfies Record<string, Array<BuildEvent>>
