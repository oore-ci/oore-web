import type {
  ProjectFirebaseConnection,
  StoreAppVitals,
  StoreInstalls,
  StoreProblem,
  StoreVersionVitals,
  StoreVital,
  StoreVitalPoint,
  StoreVitalsResponse,
} from '@oore/client/models'
import { DAY, PROJECT_IDS, ago } from '../seed'
import { DEMO_NO_ACCESS, demoStatus } from '../store-reads'

const HOUR = 3600

const PLAY_URL = 'https://play.google.com/console'

/** `gap` is a day the store had too few people to say anything about. */
export const dailyRates = (
  base: number,
  wobble: number,
  seed: number,
  gap?: number,
) =>
  Array.from({ length: 28 }, (_, i): StoreVitalPoint => {
    const wave = Math.sin((i + seed) * 0.9) + Math.sin((i + seed) * 0.37)
    return {
      label: new Date((ago(0) - (28 - i) * DAY) * 1000)
        .toISOString()
        .slice(0, 10),
      value: i === gap ? null : Math.max(0, base + wave * wobble),
    }
  })

const avg = (pts: Array<StoreVitalPoint>) => {
  const vals = pts.flatMap((p) => (p.value == null ? [] : [p.value]))
  return vals.reduce((s, v) => s + v, 0) / vals.length
}

interface Lately {
  /** The rate of the 28 days before, as a part of this one. */
  was?: [crashes: number, anrs: number]
  /** People on a day. */
  people?: number
  /** For how many days a rate over its limit has been so. */
  overFor?: number
}

export function playVitals(
  c: Array<StoreVitalPoint>,
  a: Array<StoreVitalPoint>,
  { was = [1.1, 1.05], people = 5400, overFor = 21 }: Lately = {},
): Array<StoreVital> {
  const vital = (
    kind: 'crash_rate' | 'anr_rate',
    threshold: number,
    points: Array<StoreVitalPoint>,
    before: number,
  ): StoreVital => {
    const value = avg(points)
    return {
      kind,
      value,
      unit: 'ratio',
      threshold,
      points: points.map((point, at) => ({
        ...point,
        users:
          point.value == null
            ? undefined
            : Math.round((people * (100 + ((at * 7) % 13))) / 1000) * 10,
      })),
      // It went over its limit within these 28 days, so it was under before.
      previous:
        value >= threshold
          ? Math.min(value * before, threshold * 0.96)
          : value * before,
      measured_through: points.at(-1)?.label,
      over_since:
        value >= threshold ? points.at(-1 - overFor)?.label : undefined,
    }
  }
  return [
    vital('crash_rate', 0.0109, c, was[0]),
    vital('anr_rate', 0.0047, a, was[1]),
  ]
}

/** "145 2.5.0 0.004 - -": code, name, share, crash and ANR rate, each line. */
export const versionShares = (
  spec: string,
  people = 5400,
): Array<StoreVersionVitals> =>
  spec
    .trim()
    .split('\n')
    .map((line) => {
      const [code, name, share, crashes, anrs] = line.trim().split(' ')
      return {
        version_code: Number(code),
        version_name: name === '-' ? undefined : name,
        share: Number(share),
        users: Math.round((Number(share) * people) / 10) * 10,
        crash_rate: crashes === '-' ? undefined : Number(crashes),
        anr_rate: anrs === '-' ? undefined : Number(anrs),
      }
    })

/** Google's reports are this many days behind. */
const REPORT_LAG = 4

/**
 * "145 2.5.0 0 31": code, name, then the devices of the last days, each line.
 * A version that went out later has fewer of them.
 */
export function installs(spec: string): StoreInstalls {
  const rows = spec
    .trim()
    .split('\n')
    .map((line) => {
      const [code, name, ...devices] = line.trim().split(' ')
      return { code, name, devices: devices.map(Number) }
    })
  const length = Math.max(...rows.map(({ devices }) => devices.length))
  const at = (row: (typeof rows)[number], day: number) =>
    row.devices[day - (length - row.devices.length)]
  const totals = Array.from({ length }, (_, day) =>
    rows.reduce((sum, row) => sum + (at(row, day) ?? 0), 0),
  )
  return {
    days: totals.map((_, day) =>
      new Date((ago(0) - (REPORT_LAG + length - 1 - day) * DAY) * 1000)
        .toISOString()
        .slice(0, 10),
    ),
    devices: totals.at(-1),
    versions: rows.map((row) => ({
      version_code: Number(row.code),
      version_name: row.name === '-' ? undefined : row.name,
      devices: row.devices.at(-1) ?? 0,
      shares: totals.map((total, day) => {
        const devices = at(row, day)
        return devices === undefined ? null : devices / total
      }),
    })),
  }
}

const issues = (spec: string): StoreAppVitals['issues'] =>
  spec
    .trim()
    .split('\n')
    .map((line) => {
      const [kind, cause, location, reports, users, sec, first, last] =
        line.split('|')
      const version = (told: string) => {
        const [code, name] = told.split(' ')
        return { version_code: Number(code), version_name: name }
      }
      return {
        kind: kind === 'anr' ? 'anr' : 'crash',
        cause,
        location,
        reports: Number(reports),
        users: Number(users),
        last_reported_at: ago(Number(sec)),
        first_version: version(first),
        last_version: version(last),
        url: PLAY_URL,
      }
    })

export const versionPoints = (spec: string): Array<StoreVitalPoint> =>
  spec.split(',').map((pair) => {
    const [label, value] = pair.split(':')
    return { label, value: Number(value) }
  })

/** Stored numbers; the handler adds the app's name. */
export type DemoStoreApp = Omit<StoreAppVitals, 'project_name' | 'status'> & {
  problem?: StoreProblem
}

export const demoStoreApps: Array<DemoStoreApp> = [
  {
    project_id: PROJECT_IDS.flutterShop,
    store: 'google_play',
    app_identifier: 'build.oore.demo.shop',
    vitals: playVitals(
      dailyRates(0.0042, 0.0008, 1, 11),
      dailyRates(0.0037, 0.0005, 4, 11),
      { was: [1.19, 0.95] },
    ),
    // 2.4.0 is on its way to everyone, 2.5.0 is with the testers.
    versions: versionShares(`
145 2.5.0 0.004 - -
141 2.4.0 0.09 0.0046 0.0036
140 2.3.1 0.80 0.0039 0.0038
136 2.3.0 0.07 0.0052 0.0041
129 2.2.0 0.021 0.0061 0.0044
118 2.1.0 0.008 0.0057 -
97 - 0.003 - -`),
    installs: installs(`
140 2.3.1 260 1900 6100 11800 16400 19100 20600 21500 22100 22400
136 2.3.0 24100 24300 24500 24600 24400 22900 17600 12100 7600 5100 3700 2900 2400 2100
129 2.2.0 2600 2500 2400 2350 2300 2200 2100 2000 1900 1850 1800 1750 1700 1650
118 2.1.0 720 710 700 690 680 670 660 650 640 630 620 610 600 590
97 - 240 240 240 230 230 230 230 220 220 220 220 210 210 210`),
    issues: issues(`
crash|java.lang.IllegalStateException|io.flutter.embedding.engine.FlutterJNI.ensureAttachedToNative|1284|412|3600|129 2.2.0|141 2.4.0
anr|Input dispatching timed out|com.acme.shop.checkout.PaymentSheet.onCreate|640|388|7200|140 2.3.1|141 2.4.0
crash|java.lang.OutOfMemoryError|android.graphics.BitmapFactory.nativeDecodeStream|211|97|14400|97|140 2.3.1`),
    refreshed_at: ago(7200),
  },
  {
    project_id: PROJECT_IDS.flutterShop,
    store: 'app_store',
    app_identifier: 'build.oore.demo.shop',
    vitals: [
      {
        kind: 'hang_rate',
        value: 3.1,
        unit: 's/hr',
        points: versionPoints('2.1.0:5.6,2.2.0:4.9,2.3.0:4.2,2.4.0:3.1'),
      },
      {
        kind: 'launch_time',
        value: 640,
        unit: 'ms',
        points: versionPoints('2.1.0:910,2.2.0:820,2.3.0:700,2.4.0:640'),
      },
    ],
    issues: [],
    refreshed_at: ago(10800),
  },
  {
    project_id: PROJECT_IDS.internalAdmin,
    store: 'google_play',
    app_identifier: 'build.oore.demo.admin',
    vitals: playVitals(
      dailyRates(0.0121, 0.0015, 2),
      dailyRates(0.0021, 0.0004, 7),
      { was: [0.83, 1.2], people: 640 },
    ),
    versions: versionShares(
      `
89 1.8.2 0.03 0.0098 0.0019
88 1.8.1 0.09 0.0131 0.002
86 1.8.0 0.81 0.0126 0.0021
80 1.7.4 0.06 0.0083 -`,
      640,
    ),
    installs: installs(`
89 1.8.2 12 26
88 1.8.1 9 44 88 131 162 190
86 1.8.0 180 520 910 1210 1390 1480 1530 1560 1530 1490 1450 1420 1390 1370
80 1.7.4 1490 1160 770 480 310 220 180 150 140 130 126 121 118 115
71 1.6.0 44 43 43 42 41 41 40 40 39 39 38 38 37 37`),
    issues: issues(
      `crash|kotlin.UninitializedPropertyAccessException|com.acme.admin.session.SessionStore.token|96|41|1800|86 1.8.0|88 1.8.1`,
    ),
    refreshed_at: ago(18000),
  },
  {
    project_id: PROJECT_IDS.nativePayments,
    store: 'google_play',
    app_identifier: 'build.oore.demo.payments',
    // It was read until its access was taken away.
    vitals: playVitals(
      dailyRates(0.0058, 0.0007, 5),
      dailyRates(0.0019, 0.0003, 2),
    ),
    issues: [],
    error: DEMO_NO_ACCESS.detail,
    problem: DEMO_NO_ACCESS,
    refreshed_at: ago(9 * DAY),
  },
  {
    project_id: PROJECT_IDS.nativePayments,
    store: 'app_store',
    app_identifier: 'build.oore.demo.payments',
    vitals: [],
    issues: [],
    error: null,
    refreshed_at: ago(14400),
  },
]

export function demoStoreVitals(
  projects: Array<{ id: string; name: string }>,
  stored: Array<DemoStoreApp>,
  firebase: ReadonlyMap<string, ProjectFirebaseConnection>,
): StoreVitalsResponse {
  return {
    apps: stored.flatMap(({ problem, ...app }) => {
      const project = projects.find((p) => p.id === app.project_id)
      if (!project) return []
      const checked = problem ? ago(HOUR) : app.refreshed_at
      return [
        {
          ...app,
          project_name: project.name,
          status: demoStatus(app.project_id, checked, problem),
        },
      ]
    }),
    firebase: projects.flatMap((project) =>
      (firebase.get(project.id)?.apps ?? []).map((app) => ({
        project_id: project.id,
        project_name: project.name,
        platform: app.platform,
        app_id: app.app_id,
        status: demoStatus(
          project.id,
          app.status.checked_at,
          app.status.problem ?? undefined,
        ),
      })),
    ),
  }
}
