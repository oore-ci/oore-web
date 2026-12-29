// What Crashlytics counts for the demo's apps, build by build.
import type {
  CrashlyticsCrashes,
  CrashlyticsIssue,
  ProjectFirebaseConnection,
  ProjectVersionUseResponse,
  ReleaseStore,
  StoreVersionUse,
  VersionIssue,
  VersionUse,
} from '@oore/client/models'
import { ago, PROJECT_IDS } from '../seed'
import { DEMO_NO_ROLE } from '../store-reads'

const DAYS = 14
const DAY_MS = 86_400_000
const FIREBASE = 'https://console.firebase.google.com'

const isoDay = (daysAgo: number) =>
  new Date(Date.now() - daysAgo * DAY_MS).toISOString().slice(0, 10)

/** "0.01 0.05": a share a day, ending today; shorter lists start late. */
const shares = (spec: string): Array<number | null> => {
  const known = spec.split(' ').map(Number)
  return [...Array.from({ length: DAYS - known.length }, () => null), ...known]
}

/** Crashlytics names a crash by 32 letters that say nothing. */
export function demoCrashId(title: string, subtitle: string): string {
  let hash = 0x811c9dc5
  return Array.from({ length: 4 }, (_, part) => {
    for (const letter of `${part}${title}${subtitle}`) {
      hash = Math.imul(hash ^ (letter.codePointAt(0) ?? 0), 0x01000193) >>> 0
    }
    return hash.toString(16).padStart(8, '0')
  }).join('')
}

/** "crash|StateError: No element|coupon_field.dart|9". */
const issue = (spec: string): VersionIssue => {
  const [kind, subtitle, title, devices, back] = spec.split('|')
  return {
    id: demoCrashId(title, subtitle),
    kind,
    title,
    subtitle,
    regressed: back === 'back',
    devices: Number(devices),
    url: FIREBASE,
  }
}

/** A line a version: name, build, devices, crash-free, share a day. */
const versions = (
  rows: string,
  more: Record<string, Partial<VersionUse>>,
): Array<VersionUse> =>
  rows
    .trim()
    .split('\n')
    .map((row, at) => {
      const [version_name, build, devices, rate, days] = row.split('|')
      return {
        version_name,
        build,
        devices: Number(devices),
        crash_free: Number(rate),
        shares: shares(days),
        new_issues: at < 3 ? [] : undefined,
        ...more[build],
      }
    })

const SHOP_ANDROID = versions(
  `
2.5.0|145|96|1|0.01 0.01
2.4.1|143|410|0.9978|0.02 0.04 0.05
2.4.0|141|1780|0.9914|0.01 0.05 0.19
2.3.1|140|6940|0.9961|0.01 0.05 0.2 0.44 0.61 0.7 0.75 0.77 0.76 0.71
2.3.0|136|910|0.9948|0.86 0.87 0.88 0.88 0.87 0.84 0.7 0.47 0.31 0.22 0.17 0.13 0.1 0.07
2.2.0|129|260|0.9939|0.1 0.09 0.09 0.08 0.08 0.07 0.07 0.06 0.05 0.05 0.04 0.04 0.03 0.02
`,
  {
    '141': {
      compared: {
        version_name: '2.3.1',
        build: '140',
        devices: 6510,
        crash_free: 0.9961,
      },
      new_issues: [
        'crash|StateError: No element|coupon_field.dart line 88|9',
        'anr|Input dispatching timed out|CheckoutActivity.onResume|6',
        'crash|PlatformException(sign_in_failed)|google_sign_in.dart line 41|4|back',
      ].map(issue),
    },
  },
)

const SHOP_IPHONE = versions(
  `
2.5.0|145|188|0.9947|0.02 0.03
2.4.0|141|1130|0.9982|0.02 0.06 0.11 0.17
2.3.0|135|5210|0.9979|0.71 0.76 0.8 0.83 0.85 0.87 0.88 0.89 0.9 0.91 0.9 0.86 0.82 0.77
2.2.0|128|340|0.9966|0.24 0.2 0.17 0.14 0.12 0.11 0.1 0.09 0.08 0.07 0.07 0.06 0.05 0.04
`,
  {
    '141': {
      compared: {
        version_name: '2.3.0',
        build: '135',
        devices: 5080,
        crash_free: 0.9979,
      },
      new_issues: ['crash|EXC_BAD_ACCESS|PaymentSheet.present|2'].map(issue),
    },
  },
)

const HOUR = 3600

/** "crash|StateError: No element|coupon_field.dart|9|14|2.4.0|2.4.1|2". */
const top = (rows: string): Array<CrashlyticsIssue> =>
  rows
    .trim()
    .split('\n')
    .map((row) => {
      const [kind, subtitle, title, devices, events, first, last, hours] =
        row.split('|')
      return {
        id: demoCrashId(title, subtitle),
        kind,
        title,
        subtitle,
        devices: Number(devices),
        events: Number(events),
        first_version: first,
        last_version: last,
        last_seen_at: ago(Number(hours) * HOUR),
        url: FIREBASE,
      }
    })

const SHOP = new Map<
  ReleaseStore,
  { versions: Array<VersionUse>; crashes: CrashlyticsCrashes }
>([
  [
    'google_play',
    {
      versions: SHOP_ANDROID,
      crashes: {
        crash_free_users: 0.9952,
        crash_free_days: shares(
          '0.9961 0.9963 0.9958 0.996 0.9964 0.9962 0.9959 0.996 0.9957 0.9961 0.9958 0.9949 0.9938 0.9934',
        ),
        issues: top(`
crash|IllegalStateException: Channel is closed|FlutterJNI.ensureAttachedToNative|31|44|2.2.0|2.4.0|1
anr|Input dispatching timed out|CheckoutActivity.onResume|17|19|2.3.1|2.4.1|2
crash|StateError: No element|coupon_field.dart line 88|9|14|2.4.0|2.4.0|3
crash|OutOfMemoryError|BitmapFactory.nativeDecodeStream|6|6|2.1.0|2.3.1|9
crash|PlatformException(sign_in_failed)|google_sign_in.dart line 41|4|5|2.1.0|2.4.0|20`),
        non_fatals: top(`
non_fatal|DioException [connection timeout]|catalog_api.dart line 64|412|1893|2.1.0|2.4.1|1
non_fatal|FormatException: Unexpected character|price_parser.dart line 22|138|264|2.3.1|2.4.1|2
non_fatal|PaymentDeclined: insufficient_funds|checkout_bloc.dart line 119|57|61|2.2.0|2.4.1|1
non_fatal|ImageCodecException: Failed to detect image format|product_image.dart line 37|23|88|2.4.0|2.4.0|5`),
      },
    },
  ],
  [
    'app_store',
    {
      versions: SHOP_IPHONE,
      crashes: {
        crash_free_users: 0.998,
        crash_free_days: shares(
          '0.9977 0.9979 0.9978 0.998 0.9979 0.9981 0.9978 0.9979 0.998 0.9977 0.9979 0.9981 0.9982 0.998',
        ),
        issues: top(`
crash|EXC_BAD_ACCESS KERN_INVALID_ADDRESS|ProductGallery.swift line 212|11|12|2.2.0|2.4.0|4
crash|EXC_BAD_ACCESS|PaymentSheet.present|2|2|2.4.0|2.5.0|6`),
        non_fatals: top(`
non_fatal|DioException [connection timeout]|catalog_api.dart line 64|196|702|2.2.0|2.5.0|1
non_fatal|SKErrorDomain Code=2|StoreKitBridge.purchase|14|17|2.3.0|2.5.0|7`),
      },
    },
  ],
])

export const demoShopStore = (store: ReleaseStore) => SHOP.get(store)

export const demoFirebase = (): Array<[string, ProjectFirebaseConnection]> => [
  [
    PROJECT_IDS.flutterShop,
    {
      service_account_secret: 'PLAY_SERVICE_ACCOUNT',
      service_account_secret_present: true,
      shared: true,
      apps: [
        {
          platform: 'android',
          app_id: '1:412345678901:android:3f1c0a9be27d5846',
          read_at: ago(4 * 60),
          status: { reading: false, checked_at: ago(4 * 60) },
        },
        {
          platform: 'ios',
          app_id: '1:412345678901:ios:9d0b7e52c1a84f36',
          read_at: ago(4 * 60),
          status: { reading: false, checked_at: ago(4 * 60) },
        },
      ],
      updated_at: ago(5 * 86_400),
    },
  ],
  // The account was let in on one phone's Firebase project, not the other's.
  [
    PROJECT_IDS.nativePayments,
    {
      service_account_secret: 'PLAY_SERVICE_ACCOUNT',
      service_account_secret_present: true,
      shared: true,
      apps: [
        {
          platform: 'android',
          app_id: '1:687120945533:android:b7e4410fc92a6d35',
          read_at: ago(9 * 60),
          status: { reading: false, checked_at: ago(9 * 60) },
        },
        {
          platform: 'ios',
          app_id: '1:530912874466:ios:0c6f3ad1e8b72945',
          error: DEMO_NO_ROLE.detail,
          status: {
            reading: false,
            checked_at: ago(9 * 60),
            problem: DEMO_NO_ROLE,
          },
        },
      ],
      updated_at: ago(2 * 86_400),
    },
  ],
]

/** An app connected during the visit has not been read yet. */
export function demoVersionUse(
  projectId: string,
  connection: ProjectFirebaseConnection | undefined,
): ProjectVersionUseResponse {
  const days = Array.from({ length: DAYS }, (_, at) => isoDay(DAYS - 1 - at))
  return {
    project_id: projectId,
    connected: Boolean(connection),
    stores: (connection?.apps ?? []).map((app): StoreVersionUse => {
      const store = app.platform === 'ios' ? 'app_store' : 'google_play'
      const read =
        projectId === PROJECT_IDS.flutterShop && app.read_at
          ? SHOP.get(store)
          : undefined
      return {
        store,
        days,
        versions: read?.versions ?? [],
        crashes: read?.crashes,
        read_at: app.read_at,
      }
    }),
  }
}
