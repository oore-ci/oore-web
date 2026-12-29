import { BUILD_IDS, PROJECT_IDS, USER_IDS, ago } from '../seed'
import { ENVIRONMENT_IDS } from './environment-ids'
import type { Release, ReleaseHistoryEntry } from '@oore/client/models'

export const RELEASE_IDS = {
  shopProduction: 'rel-demo-001',
  shopPrevious: 'rel-demo-002',
  adminInternal: 'rel-demo-003',
  shopInternal: 'rel-demo-004',
  shopBeta: 'rel-demo-005',
  shopAlpha: 'rel-demo-014',
  shopInternalNext: 'rel-demo-006',
  shopTestflight: 'rel-demo-007',
  shopAppStore: 'rel-demo-008',
  adminProduction: 'rel-demo-009',
  paymentsAppStore: 'rel-demo-010',
  paymentsTestflight: 'rel-demo-011',
  adminClosed: 'rel-demo-012',
  shopAppStoreLive: 'rel-demo-013',
} as const

const DEFAULT_POLICY = {
  steps: [0.01, 0.05, 0.2, 0.5, 1],
  interval_hours: 24,
  crash_rate_threshold: 0.02,
  approval: 'none' as const,
}
export const EARLY = {
  min_day: 3,
  max_hang_rate: 2,
  max_launch_time_ms: 800,
}
const FULL_POLICY = { ...DEFAULT_POLICY, steps: [1] }
const PACKAGES = new Map<string, string>([
  [PROJECT_IDS.flutterShop, 'build.oore.demo.shop'],
  [PROJECT_IDS.internalAdmin, 'build.oore.demo.admin'],
  [PROJECT_IDS.nativePayments, 'build.oore.demo.payments'],
])
const STORE_ERR =
  "Adding version to review submission failed (409 Conflict): STATE_ERROR.ENTITY_STATE_INVALID: This resource cannot be reviewed, please check associated errors to see why.\n- An age rating declaration update is required before this version can be submitted.\n- You must provide a value for the attribute 'whatsNew' with this request."
const OWNER_ACTOR = {
  actor_id: USER_IDS.owner,
  actor_email: 'demo+owner@oore.build',
}

/** Stored releases; the handlers add project_name and allowed_actions. */
export type DemoRelease = Omit<Release, 'allowed_actions' | 'project_name'>

const R = RELEASE_IDS
const P = PROJECT_IDS
const B = BUILD_IDS
const E = ENVIRONMENT_IDS
const D = 86400
const H = 3600

const EXTRA = new Map<string, Partial<DemoRelease>>([
  [
    R.shopAppStore,
    {
      state_reason: `App Store Connect refused the request: ${STORE_ERR}`,
      store_status: 'PREPARE_FOR_SUBMISSION',
      console_url:
        'https://appstoreconnect.apple.com/apps/6450000001/distribution/ios/version/inflight',
      origin: 'oore',
      store_error: STORE_ERR,
      store_error_since: ago(200),
    },
  ],
  [
    R.shopTestflight,
    {
      policy: FULL_POLICY,
      environment_id: E.shopTestflight,
      environment_name: 'TestFlight',
      testflight_usage: {
        installs: 18,
        invites: 25,
        sessions: 214,
        crashes: 1,
        feedback: 3,
        read_at: ago(60 * 22),
      },
    },
  ],
  [
    R.shopProduction,
    {
      rollout_fraction: 0.2,
      next_fraction: 0.5,
      next_step_at: ago(-H * 9),
      health: 'healthy',
      crash_rate: 0.004,
      crash_rate_threshold: 0.02,
      environment_id: E.shopProduction,
      environment_name: 'Production',
      promoted_from_release_id: R.shopBeta,
    },
  ],
  [
    R.shopInternalNext,
    {
      policy: FULL_POLICY,
      environment_id: E.shopInternal,
      environment_name: 'Internal',
    },
  ],
  [
    R.shopBeta,
    {
      rollout_fraction: 0.5,
      next_fraction: 1,
      health: 'breached',
      crash_rate: 0.024,
      crash_rate_threshold: 0.02,
      policy: { ...DEFAULT_POLICY, steps: [0.5, 1], interval_hours: 12 },
      environment_id: E.shopBeta,
      environment_name: 'Beta',
      promoted_from_release_id: R.shopInternal,
    },
  ],
  [
    R.shopInternal,
    {
      policy: FULL_POLICY,
      environment_id: E.shopInternal,
      environment_name: 'Internal',
    },
  ],
  [
    R.shopAppStoreLive,
    {
      rollout_fraction: 0.1,
      next_fraction: 0.2,
      next_step_at: ago(-H * 15),
      policy: {
        ...DEFAULT_POLICY,
        steps: [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1],
        phased_release_policy: EARLY,
      },
      phased_release: {
        state: 'active',
        day: 4,
        percent: 10,
        read_at: ago(60 * 6),
        policy_note:
          'hang rate of version 2.4.0 is 3.1 s/hr, over the limit of 2.0',
      },
    },
  ],
  [R.adminInternal, { rollout_fraction: 1, policy: FULL_POLICY }],
  [
    R.shopPrevious,
    { health: 'healthy', crash_rate: 0.003, crash_rate_threshold: 0.02 },
  ],
  [
    R.adminProduction,
    {
      origin: 'adopted',
      auto_rollout: false,
      console_url:
        'https://play.google.com/apps/publish/?package=build.oore.demo.admin',
      rollout_fraction: 0.1,
      health: 'healthy',
      crash_rate: 0.004,
      crash_rate_threshold: 0.02,
    },
  ],
  [
    R.paymentsAppStore,
    {
      state_reason:
        'Guideline 2.1 - Performance - App Completeness. We were unable to sign in with the demo account you provided: the app showed "Something went wrong" after tapping Continue. Please check the account works, or include a video of sign-in, and resubmit.',
      store_status: 'REJECTED',
      submission_schedule: {
        id: 'subm-demo-001',
        submit_at: Math.ceil(ago(-D * 3) / H) * H,
        status: 'scheduled',
        created_by_email: OWNER_ACTOR.actor_email,
      },
      console_url:
        'https://appstoreconnect.apple.com/apps/6450000003/distribution/ios/version/inflight',
    },
  ],
  [R.paymentsTestflight, { policy: FULL_POLICY }],
  [R.adminClosed, { typical_review_seconds: H * 5 }],
])

const STATES = new Map<string, DemoRelease['state']>([
  ['uploading', 'uploading'],
  ['processing', 'processing'],
  ['blocked', 'blocked'],
  ['in_review', 'in_review'],
  ['approved', 'approved'],
  ['rejected', 'rejected'],
  ['rolling', 'rolling'],
  ['paused', 'paused'],
  ['halted', 'halted'],
  ['complete', 'complete'],
  ['failed', 'failed'],
])

// id|project|store|track|ver|code|state|createdAgo|updatedAgo|buildId|buildNum
const RELEASE_ROWS = `
${R.shopAppStore}|${P.flutterShop}|app_store|app_store|2.5.1|146|blocked|250|250|${B.succeeded8}|146
${R.shopTestflight}|${P.flutterShop}|app_store|Internal|2.5.0|145|complete|4300|3900|${B.succeeded7}|145
${R.shopProduction}|${P.flutterShop}|google_play|production|2.4.0|141|rolling|${D * 2 + H}|${H * 15}|${B.succeeded1}|141
${R.shopInternalNext}|${P.flutterShop}|google_play|internal|2.5.0|145|complete|4700|4700|${B.succeeded7}|145
${R.shopBeta}|${P.flutterShop}|google_play|open|2.4.0|141|halted|${D * 4}|${H * 6}|${B.succeeded1}|141
${R.shopAlpha}|${P.flutterShop}|google_play|closed|2.4.1|143|complete|${D * 3}|${D * 3}||
${R.shopInternal}|${P.flutterShop}|google_play|internal|2.4.0|141|complete|${D * 5}|${D * 5}|${B.succeeded1}|141
${R.adminInternal}|${P.internalAdmin}|google_play|internal|1.8.2|89|paused|${D}|${H * 3}|${B.succeeded2}|89
${R.shopPrevious}|${P.flutterShop}|google_play|production|2.3.1|140|complete|${D * 9}|${D * 5}|${B.succeeded3}|140
${R.adminProduction}|${P.internalAdmin}|google_play|production|1.8.1|88|rolling|${H * 20}|${H * 20}||
${R.paymentsAppStore}|${P.nativePayments}|app_store|app_store|3.2.0|44|rejected|${D * 2}|${H * 6}|${B.succeeded6}|44
${R.paymentsTestflight}|${P.nativePayments}|app_store|Beta|3.1.0|39|complete|${D * 84}|${D * 84 - H}||
${R.shopAppStoreLive}|${P.flutterShop}|app_store|app_store|2.4.0|141|rolling|${D * 5}|${H * 9}|${B.succeeded1}|141
${R.adminClosed}|${P.internalAdmin}|google_play|closed|1.9.0|89|in_review|${H * 2}|${H * 2}|${B.succeeded2}|89
`
  .trim()
  .split('\n')

export const demoReleases: Array<DemoRelease> = RELEASE_ROWS.map((line) => {
  const [
    id,
    project_id,
    rawStore,
    track,
    version_name,
    code,
    rawState,
    created,
    updated,
    buildId,
    buildNum,
  ] = line.split('|')
  const store = rawStore === 'app_store' ? 'app_store' : 'google_play'
  const state = STATES.get(rawState) ?? 'complete'
  return {
    id,
    project_id,
    build_id: buildId || null,
    build_number: buildNum ? Number(buildNum) : null,
    artifact_id: null,
    store,
    platform: store === 'app_store' ? 'ios' : 'android',
    track,
    package_name: PACKAGES.get(project_id) ?? 'build.oore.demo.shop',
    version_name,
    version_code: Number(code),
    state,
    auto_rollout: true,
    rollout_fraction: state === 'complete' ? 1 : 0,
    next_fraction: null,
    next_step_at: null,
    health: 'unknown',
    crash_rate: null,
    crash_rate_threshold: null,
    policy: DEFAULT_POLICY,
    awaiting_approval: false,
    created_at: ago(Number(created)),
    updated_at: ago(Number(updated)),
    ...EXTRA.get(id),
  }
})

const hist = (spec: string): Array<ReleaseHistoryEntry> =>
  spec
    .trim()
    .split('\n')
    .map((line) => {
      const [id, at, to, from, fromF, toF, actor, reason] = line.split('|')
      const entry: ReleaseHistoryEntry = {
        id,
        at: ago(Number(at)),
        to_state: STATES.get(to) ?? 'rolling',
      }
      if (from) entry.from_state = STATES.get(from)
      if (fromF) entry.from_fraction = Number(fromF)
      if (toF) entry.to_fraction = Number(toF)
      if (actor) Object.assign(entry, OWNER_ACTOR)
      if (reason) entry.reason = reason.replaceAll('\\n', '\n')
      return entry
    })

export const demoReleaseHistory = {
  [R.adminProduction]: hist(
    `relh-demo-011|${H * 20}|rolling|||||Found rolling out in Play Console`,
  ),
  [R.shopAppStore]: hist(`
relh-demo-010|200|blocked|processing||||App Store Connect refused the request: ${STORE_ERR.replaceAll('\n', '\\n')}
relh-demo-009|250|processing|||||Uploaded to App Store Connect; waiting for Apple to process the build`),
  [R.shopProduction]: hist(`
relh-demo-004|${H * 15}|rolling|rolling|0.05|0.2
relh-demo-003|${D + H * 15}|rolling|rolling|0.01|0.05
relh-demo-002|${D * 2}|rolling|in_review|0|0.01
relh-demo-001|${D * 2 + H}|uploading||||1|Spring checkout release`),
  [R.shopBeta]: hist(`
relh-demo-014|${H * 6}|halted|rolling||||crash rate 2.40% reached the 2.00% threshold
relh-demo-013|${D * 4 - H}|rolling|in_review|0|0.5
relh-demo-012|${D * 4}|uploading||||1`),
  [R.paymentsAppStore]: hist(`
relh-demo-017|${H * 6}|rejected|in_review||||Guideline 2.1 - Performance - App Completeness
relh-demo-016|${D * 2 - H}|in_review|processing
relh-demo-015|${D * 2}|processing||||1|Uploaded to App Store Connect; waiting for Apple to process the build`),
  [R.adminInternal]: hist(`
relh-demo-006|${H * 3}|paused|rolling|||1|Waiting on QA sign-off
relh-demo-005|${D}|uploading||||1`),
  [R.shopPrevious]: hist(`
relh-demo-008|${D * 5}|complete|rolling|0.5|1
relh-demo-007|${D * 9}|uploading||||1`),
} satisfies Partial<Record<string, Array<ReleaseHistoryEntry>>>
