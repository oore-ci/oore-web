// The two ends of who uses Oore, made from a seed so every load is the same:
// `solo` is one person with one app and one Mac, `portfolio` is a company
// with 300 apps. The handlers page them the way the daemon does.
import type {
  Artifact,
  AuditLogEntry,
  Build,
  BuildStatus,
  Pipeline,
  Runner,
  SigningIdentity,
  User,
} from '@oore/client/models'
import { random } from './data/build-insights'
import { demoIntegrations, demoInstallations } from './data/integrations'
import { makePipeline } from './data/pipelines'
import { GITHUB_DEMO_AVATAR_URL } from './data/projects'
import type { DemoRelease } from './data/releases'
import { demoRunners } from './data/runners'
import {
  dailyRates,
  playVitals,
  versionPoints,
  versionShares,
  type DemoStoreApp,
} from './data/store-vitals'
import { demoUsers } from './data/users'
import { INTEGRATION_IDS, USER_IDS, ago } from './seed'
import {
  DEMO_SHARED_KEY_ID,
  type DemoAppStoreConnection,
  type DemoPlayConnection,
  type DemoProject,
} from './state'
import { DEMO_NO_ACCESS } from './store-reads'

const H = 3600
const D = 24 * H
const OWNER = 'demo+owner@oore.build'

const pad = (n: number) => String(n).padStart(3, '0')
const slug = (name: string) => name.toLowerCase().replaceAll(' ', '-')

interface BuildSpec {
  pipeline: Pipeline
  number: number
  status: BuildStatus
  /** Seconds ago it was asked for. */
  at: number
  /** Seconds it ran. */
  ran: number
  title: string
  by: string
  author: string
  branch?: string
  runner: string
}

const GOING = new Set<BuildStatus>(['queued', 'running'])

function makeBuild(spec: BuildSpec): Build {
  const { pipeline, number, status, at, ran } = spec
  const started = status === 'queued' ? undefined : ago(at - 20)
  const finished = GOING.has(status) ? undefined : ago(at - 20 - ran)
  // Checkout, then the build itself, then the files: enough for a timeline.
  const steps = (
    [
      ['checkout', 0, 0.03],
      ['build-1', 0.03, 0.95],
      ['artifacts', 0.95, 1],
    ] as const
  ).slice(0, status === 'succeeded' ? 3 : 2)
  return {
    id: `build-${pipeline.id}-${number}`,
    project_id: pipeline.project_id,
    pipeline_id: pipeline.id,
    build_number: number,
    status,
    trigger_type: 'webhook',
    trigger_event: 'push',
    trigger_actor: spec.by,
    branch: spec.branch ?? 'main',
    commit_sha: (number * 7_919 + at)
      .toString(16)
      .padStart(7, 'c')
      .repeat(6)
      .slice(0, 40),
    commit_title: spec.title,
    commit_author: spec.author,
    version_name: `${1 + Math.floor(number / 40)}.${number % 40}.0`,
    version_code: number,
    config_snapshot: {},
    runner_id: started ? spec.runner : undefined,
    queued_at: ago(at),
    created_at: ago(at),
    started_at: started,
    finished_at: finished,
    updated_at: finished ?? started ?? ago(at),
    step_results: finished
      ? steps.map(([name, from, to]) => ({
          name,
          status:
            status !== 'succeeded' && name === 'build-1'
              ? 'failed'
              : 'succeeded',
          exit_code: 0,
          started_at: ago(at - 20 - from * ran),
          finished_at: ago(at - 20 - to * ran),
          duration_ms: Math.round((to - from) * ran) * 1000,
        }))
      : undefined,
  }
}

/** The files phones install, for a build that passed. */
function phoneFiles(build: Build, app: string): Array<Artifact> {
  const bundle = `dev.example.${slug(app).replaceAll('-', '')}`
  const version = build.version_name ?? '1.0.0'
  const file = (
    kind: 'aab' | 'apk' | 'ipa',
    size: number,
    metadata: Artifact['metadata'],
  ): Artifact => ({
    id: `${build.id}-${kind}`,
    build_id: build.id,
    name: kind === 'ipa' ? `${app}.ipa` : `app-release.${kind}`,
    artifact_type: kind,
    file_path: `build/${kind}/app-release.${kind}`,
    file_size: size,
    metadata,
    state: 'available',
    created_at: build.updated_at,
  })
  return [
    file('aab', 24_100_000, {}),
    file('apk', 21_400_000, {
      android_app: {
        version_name: version,
        version_code: String(build.build_number),
      },
    }),
    file('ipa', 28_900_000, {
      ios_app: {
        bundle_identifier: bundle,
        display_name: app,
        version,
        build_number: String(build.build_number),
      },
      ios_signing: {
        bundle_ids: [bundle],
        effective_export_method: 'release-testing',
      },
    }),
  ]
}

const makeProject = (
  id: string,
  name: string,
  description: string,
  createdAgo: number,
): DemoProject => ({
  id,
  name,
  description,
  repository_id: `repo-${id}`,
  repository_full_name: `acme-corp/${slug(name)}`,
  repository_avatar_url: GITHUB_DEMO_AVATAR_URL,
  default_branch: 'main',
  settings: {},
  auto_add_pipelines: true,
  created_by: USER_IDS.owner,
  created_at: ago(createdAgo),
  updated_at: ago(createdAgo / 9),
})

const SOLO_COMMITS = [
  'Remember the last bird I looked at',
  'Bigger photos on the list',
  'Fix the search box losing focus',
  'Offline map tiles',
  'Add a dark theme',
  'Sort sightings by date',
]

/** A hobbyist: one Flutter app, built on their own Mac for their own phone. */
export function solo() {
  const app: DemoProject = {
    ...makeProject(
      'proj-solo',
      'Birdlog',
      'The birds I saw, and where',
      70 * D,
    ),
    repository_id: 'local:birdlog',
    repository_full_name: 'birdlog',
    repository_provider: 'local_git',
    repository_avatar_url: undefined,
  }
  const pipeline = makePipeline(
    'pipe-solo',
    app.id,
    'Phone builds',
    '.oore.yaml',
    ['android', 'ios'],
    70 * D,
    20 * D,
  )
  const runner: Runner = {
    ...structuredClone(demoRunners[0]),
    id: 'runner-solo',
    name: 'macbook-air',
  }
  const builds = Array.from({ length: 12 }, (_, index) =>
    makeBuild({
      pipeline,
      number: 12 - index,
      status: index === 3 || index === 8 ? 'failed' : 'succeeded',
      at: Math.round((0.6 + index * 3.7) * D),
      ran: 380 + ((index * 53) % 140),
      title: SOLO_COMMITS[index % SOLO_COMMITS.length],
      by: OWNER,
      author: 'Alex Chen',
      runner: runner.id,
    }),
  )
  return {
    users: demoUsers.slice(0, 1),
    projects: [app],
    pipelines: [pipeline],
    builds,
    runners: [runner],
    artifacts: Object.fromEntries(
      builds
        .filter((build) => build.status === 'succeeded')
        .map((build) => [build.id, phoneFiles(build, app.name)]),
    ),
  }
}

const words = (list: string) => list.split(',')
export const FLAGSHIPS = words(
  'Tideway,Tideway Pay,Tideway Driver,Tideway Business',
)
const BRANDS = words(
  'Harbor,Juniper,Lumen,Cedar,Atlas,Ember,Orchard,Pioneer,Saffron,Willow,Meridian,Copper,Nimbus,Quarry,Rowan,Sierra,Velvet,Zephyr,Marlow,Fennel',
)
const KINDS = words(
  'Rides,Merchant,Loyalty,Wallet,Courier,Kiosk,Bookings,Rewards,Support,Staff,Fleet,Inventory,Returns,Partner,Tickets',
)
const FIRST_NAMES = words(
  'Ana,Bilal,Chloe,Dmitri,Esra,Femi,Grace,Hiro,Ines,Jonas,Kavya,Liam,Mei,Noor,Omar,Pia,Quinn,Rosa,Sven,Tara,Uma,Viktor,Wren,Yara',
)
const LAST_NAMES = words(
  'Okafor,Lindqvist,Rao,Moreau,Santos,Novak,Haddad,Kim,Larsen,Mbeki,Petrov',
)
const COMMITS = words(
  'Fix sign-in on small screens,Update the payment SDK,Translate the settings page,Bump Flutter to 3.24.3,Show delivery times,Fix a crash on resume,New onboarding pictures,Cache the home feed,Accessibility labels for the cart,Use the shared theme',
)
const APPS = 300
/** The flagships and the apps after them are in the stores. */
const IN_STORES = 60
const BUSY = 180

const appName = (index: number) =>
  FLAGSHIPS[index] ??
  `${BRANDS[(index * 7) % BRANDS.length]} ${KINDS[Math.floor(index / BRANDS.length)]}`

/** What a small share of the newest releases ran into. */
const RELEASE_TROUBLE = new Map<number, DemoRelease['state']>([
  [9, 'halted'],
  [17, 'rejected'],
  [31, 'blocked'],
  [44, 'rejected'],
])

/** Every version an app in the stores sent there, the newest still moving. */
function storeReleases(app: DemoProject, index: number): Array<DemoRelease> {
  const every = (index < FLAGSHIPS.length ? 7 : 11 + (index % 9)) * D
  const moves = index < FLAGSHIPS.length || index % 6 === 0
  return Array.from({ length: 8 }, (_, nth): DemoRelease => {
    const play = nth % 2 === 0
    const newest = nth < 2
    const state =
      (play === (index % 2 === 1) && newest && RELEASE_TROUBLE.get(index)) ||
      (newest && moves
        ? play
          ? 'rolling'
          : index % 4 === 0
            ? 'complete'
            : 'in_review'
        : 'complete')
    const at = ago((index % 7) * 9 * H + 5 * H + Math.floor(nth / 2) * every)
    const code = 400 - index - Math.floor(nth / 2) * 6
    return {
      id: `rel-${app.id}-${nth}`,
      project_id: app.id,
      store: play ? 'google_play' : 'app_store',
      platform: play ? 'android' : 'ios',
      track: play ? 'production' : 'app_store',
      package_name: `com.acme.${slug(app.name).replaceAll('-', '')}`,
      version_name: `${2 + (index % 5)}.${20 - Math.floor(nth / 2)}.0`,
      version_code: code,
      state,
      state_reason:
        state === 'rejected'
          ? play
            ? 'Data safety: the form does not mention location data.'
            : 'Guideline 2.1: the demo account could not sign in.'
          : state === 'blocked'
            ? 'The age rating needs an update.'
            : null,
      console_url: play
        ? `https://play.google.com/apps/publish/?package=com.acme.${slug(app.name).replaceAll('-', '')}`
        : `https://appstoreconnect.apple.com/apps/${6_460_000_000 + index}/distribution/ios/version/inflight`,
      auto_rollout: play,
      rollout_fraction: state === 'complete' ? 1 : play ? 0.2 : 0,
      next_fraction: state === 'rolling' ? 0.5 : null,
      next_step_at: state === 'rolling' ? ago(-9 * H) : null,
      health: state === 'halted' ? 'breached' : 'healthy',
      crash_rate: play ? (state === 'halted' ? 0.026 : 0.003) : null,
      crash_rate_threshold: play ? 0.02 : null,
      policy: {
        steps: [0.05, 0.2, 0.5, 1],
        interval_hours: 24,
        crash_rate_threshold: 0.02,
        approval: 'none',
      },
      awaiting_approval: false,
      created_at: at,
      updated_at: at,
    }
  })
}

interface Told {
  crashes?: number
  freezes?: number
  /** Google Play does not answer; it may have done so before. */
  refused?: 'always' | 'lately'
  /** It is in the stores, and too few people have it to say anything. */
  few?: boolean
  unread?: boolean
}

/** What the stores say of the four big apps, and of the odd ones after them. */
const TOLD = new Map<number, Told>([
  [0, { crashes: 0.0038, freezes: 0.0014 }],
  [1, { crashes: 0.0052, freezes: 0.0041 }],
  [2, { crashes: 0.0127, freezes: 0.0026 }],
  [3, { refused: 'always' }],
  [12, { crashes: 0.0132 }],
  [21, { freezes: 0.0061 }],
  [27, { crashes: 0.0118 }],
  [33, { crashes: 0.0089 }],
  [38, { refused: 'lately' }],
  [52, { few: true }],
  [55, { few: true }],
  [59, { unread: true }],
])

function storeNumbers(app: DemoProject, index: number): Array<DemoStoreApp> {
  const told = TOLD.get(index) ?? {}
  const { refused } = told
  const silent = told.few || told.unread
  const shared = {
    project_id: app.id,
    app_identifier: `com.acme.${slug(app.name).replaceAll('-', '')}`,
    issues: [],
    refreshed_at: told.unread ? null : ago(((index * 17) % 300) * 60),
  }
  const crashes = told.crashes ?? 0.002 + (index % 9) * 0.0002
  const freezes = told.freezes ?? 0.0016 + (index % 5) * 0.0002
  const big = index < FLAGSHIPS.length
  const launch = 480 + ((index * 41) % 500)
  const hangs = 1.4 + ((index * 7) % 30) / 10
  const major = 2 + (index % 5)
  const people = big ? 84_000 - index * 9_000 : 900 + ((index * 613) % 7_000)
  // The newest version is still too new to have numbers.
  const versions = (now: number, step: number) =>
    versionPoints(
      [3, 2, 1, 0]
        .map((back) => `${major}.${19 - back}.0:${now + back * step}`)
        .join(','),
    )
  return [
    {
      ...shared,
      store: 'google_play',
      vitals:
        silent || refused === 'always'
          ? []
          : playVitals(
              dailyRates(crashes, 0.0004, index, big ? 9 + index : undefined),
              dailyRates(
                freezes,
                0.0002,
                index + 3,
                big ? 9 + index : undefined,
              ),
              {
                was: [0.86 + (index % 5) * 0.09, 0.9 + (index % 3) * 0.1],
                people,
                // One has been over it for longer than Oore looks back.
                overFor: index === 12 ? 90 : 9 + (index % 12),
              },
            ),
      versions:
        silent || refused
          ? undefined
          : versionShares(
              [0.2, 0.71, 0.07, 0.012]
                .map((share, back) =>
                  [
                    400 - index - back * 6,
                    `${major}.${20 - back}.0`,
                    share,
                    (crashes * (1.08 - back * 0.05)).toFixed(4),
                    (freezes * (0.96 + back * 0.03)).toFixed(4),
                  ].join(' '),
                )
                .join('\n'),
              people,
            ),
      issues:
        silent || refused
          ? []
          : [
              {
                kind: 'crash',
                cause: 'java.lang.IllegalStateException',
                location: 'io.flutter.embedding.engine.FlutterJNI',
                reports: 40 + ((index * 37) % 400),
                users: 20 + ((index * 23) % 190),
                last_reported_at: ago(((index * 11) % 70) * H),
                first_version: {
                  version_code: 388 - index,
                  version_name: `${major}.18.0`,
                },
                last_version: {
                  version_code: 400 - index,
                  version_name: `${major}.20.0`,
                },
              },
            ],
      error: refused ? DEMO_NO_ACCESS.detail : null,
      problem: refused && DEMO_NO_ACCESS,
      refreshed_at:
        refused === 'always'
          ? null
          : refused
            ? ago(9 * D)
            : shared.refreshed_at,
    },
    {
      ...shared,
      store: 'app_store',
      vitals: silent
        ? []
        : [
            ...(big || index % 3 === 0
              ? [
                  {
                    kind: 'hang_rate' as const,
                    value: hangs,
                    unit: 's/hr',
                    points: versions(hangs, 0.4),
                  },
                ]
              : []),
            {
              kind: 'launch_time',
              value: launch,
              unit: 'ms',
              points: versions(launch, 30),
            },
          ],
    },
  ]
}

function company(next: () => number): Array<User> {
  const people = Array.from({ length: 36 }, (_, index): User => {
    const first = FIRST_NAMES[index % FIRST_NAMES.length]
    const last = LAST_NAMES[index % LAST_NAMES.length]
    return {
      id: `usr-acme-${pad(index)}`,
      email: `${first}.${last}@example.com`.toLowerCase(),
      display_name: `${first} ${last}`,
      role: index < 3 ? 'admin' : index % 6 === 0 ? 'qa_viewer' : 'developer',
      status: index === 35 ? 'invited' : 'active',
      created_at: ago(Math.round((10 + next() * 700) * D)),
      updated_at: ago(Math.round(next() * 9 * D)),
    }
  })
  return [...demoUsers.slice(0, 4), ...people]
}

function machines(): Array<Runner> {
  const [mac, , linux] = demoRunners
  return Array.from({ length: 12 }, (_, index) => {
    const isMac = index < 9
    const seen = index === 7 ? 3 * H : 5 + index
    return {
      ...structuredClone(isMac ? mac : linux),
      id: `runner-acme-${pad(index)}`,
      name: isMac
        ? `mac-mini-rack-${pad(index + 1)}`
        : `linux-android-${pad(index - 8)}`,
      status: index === 7 ? 'offline' : index < 6 ? 'busy' : 'online',
      last_heartbeat_at: ago(seen),
      created_at: ago((index + 3) * 40 * D),
      updated_at: ago(seen),
    }
  })
}

/** How often an app builds: four all day, some weekly, a long tail rarely. */
function cadence(index: number) {
  if (index < FLAGSHIPS.length) return { count: 150, days: 30 }
  if (index < IN_STORES) return { count: 20, days: 30 }
  if (index < BUSY) return { count: 8, days: 45 }
  return { count: 2, days: 300 }
}

/** A company with 300 apps: four big ones, a middle, and a long tail. With
 * fewer asked for it is a team that has only the big ones. */
export function portfolio(count = APPS) {
  const next = random(300)
  const users = company(next)
  const runners = machines().slice(0, count < APPS ? 3 : undefined)
  const developers = users.filter((user) => user.role === 'developer')
  const teamOf = (index: number) =>
    [0, 1, 2, 3].map((nth) => developers[(index * 5 + nth) % developers.length])
  const projects = Array.from({ length: count }, (_, index) => {
    const name = appName(index)
    return makeProject(
      `proj-acme-${pad(index)}`,
      name,
      `${name} for customers and staff`,
      Math.round((20 + next() * 900) * D),
    )
  })
  const pipelines: Array<Pipeline> = []
  const builds: Array<Build> = []
  for (const [index, project] of projects.entries()) {
    const lanes =
      index < IN_STORES ? ['Android Release', 'iOS Release'] : ['CI']
    const own = lanes.map((name, lane) =>
      makePipeline(
        `pipe-${project.id}-${lane}`,
        project.id,
        name,
        `.oore/${slug(name)}.yaml`,
        lanes.length === 1
          ? ['android', 'ios']
          : lane === 0
            ? 'android'
            : 'ios',
        200 * D,
        9 * D,
      ),
    )
    pipelines.push(...own)
    const { count: most, days } = cadence(index)
    const team = teamOf(index)
    const broken = index % 23 === 11
    for (let nth = 0; nth < most; nth += 1) {
      const person = team[nth % team.length]
      const going = nth === 0 && index % 31 < 1
      const status: BuildStatus = going
        ? index < IN_STORES * 2
          ? 'running'
          : 'queued'
        : broken && nth < 2
          ? 'failed'
          : nth > 1 && next() < 0.08
            ? 'failed'
            : 'succeeded'
      builds.push(
        makeBuild({
          pipeline: own[nth % own.length],
          number: most - nth,
          status,
          at: going
            ? 60 + index
            : Math.round(((nth + next()) / most) * days * D) + 2 * H,
          ran: 260 + Math.round(next() * 900),
          title: COMMITS[Math.floor(next() * COMMITS.length)],
          by: person.email,
          author: person.display_name ?? person.email,
          branch: next() < 0.3 ? 'develop' : 'main',
          runner: runners[Math.floor(next() * Math.min(7, runners.length))].id,
        }),
      )
    }
  }
  // One release build waits for a yes.
  const held = builds.find((build) => build.status === 'queued')
  if (held) {
    held.approval = {
      state: 'pending',
      requested_at: held.queued_at,
      can_decide: true,
    }
  }
  const newest = new Map<string, Build>()
  for (const build of builds) {
    if (build.status === 'succeeded' && !newest.has(build.project_id)) {
      newest.set(build.project_id, build)
    }
  }
  const inStores = projects.slice(0, IN_STORES)
  return {
    users,
    runners,
    projects,
    pipelines,
    builds,
    favoriteProjects: {
      [USER_IDS.owner]: inStores.slice(0, 4).map((app) => app.id),
    },
    projectRoles: Object.fromEntries(
      projects.map((app, index) => [
        app.id,
        Object.fromEntries([
          ...teamOf(index).map((user) => [user.id, 'developer'] as const),
          ...(index % 8 === 0
            ? ([[USER_IDS.qaViewer, 'viewer']] as const)
            : []),
        ]),
      ]),
    ),
    releases: inStores.flatMap(storeReleases),
    storeVitals: inStores.flatMap(storeNumbers),
    signingIdentities: inStores.map((app, index): SigningIdentity => ({
      id: `sid-${app.id}`,
      project_id: app.id,
      name: 'App Store',
      kind: 'ios_distribution',
      filename: 'distribution.p12',
      team_id: 'A1B2C3D4E5',
      export_method: 'app_store',
      // One certificate runs out within the month.
      expires_at: ago(-(index === 14 ? 12 : 120 + index) * D),
      profiles: [
        {
          bundle_id: `com.acme.${slug(app.name).replaceAll('-', '')}`,
          profile_name: `${app.name} App Store`,
          expires_at: ago(-(index === 14 ? 12 : 120 + index) * D),
        },
      ],
      created_at: ago(200 * D),
      updated_at: ago(200 * D),
    })),
    // One account and one key publish every app that is in the stores.
    playConnections: new Map<string, DemoPlayConnection>(
      inStores.map((app) => [
        app.id,
        {
          service_account_secret: 'PLAY_SERVICE_ACCOUNT',
          package_name: `com.acme.${slug(app.name).replaceAll('-', '')}`,
          updated_at: ago(90 * D),
        },
      ]),
    ),
    appStoreConnections: new Map<string, DemoAppStoreConnection>(
      inStores.map((app) => [
        app.id,
        {
          key_id: DEMO_SHARED_KEY_ID,
          bundle_id: `com.acme.${slug(app.name).replaceAll('-', '')}`,
          updated_at: ago(90 * D),
        },
      ]),
    ),
    artifacts: Object.fromEntries(
      projects.flatMap((app) => {
        const build = newest.get(app.id)
        return build ? [[build.id, phoneFiles(build, app.name)]] : []
      }),
    ),
    integrations: demoIntegrations.slice(0, 1),
    installations: demoInstallations,
    repositories: {
      [INTEGRATION_IDS.github]: projects.map((app, index) => ({
        id: `repo-${app.id}`,
        installation_id: 'install-001',
        external_id: String(5_000 + index),
        full_name: `acme-corp/${slug(app.name)}`,
        default_branch: 'main',
        is_private: true,
        created_at: app.created_at,
        updated_at: app.updated_at,
      })),
    },
    auditLogs: builds
      .toSorted((a, b) => b.created_at - a.created_at)
      .slice(0, 400)
      .map((build, index): AuditLogEntry => ({
        id: 400 - index,
        action: 'build_created',
        actor_id: users.find((user) => user.email === build.trigger_actor)?.id,
        actor_email: build.trigger_actor,
        resource_type: 'build',
        resource_id: build.id,
        details: JSON.stringify({
          project_id: build.project_id,
          pipeline_id: build.pipeline_id,
          build_number: build.build_number,
        }),
        created_at: build.created_at,
      })),
  }
}
