import type {
  AppUse,
  KeyEvent,
  NewIssue,
  Told,
  VersionUse,
} from '../../data/version-use'
import { ago, PROJECT_IDS } from '../seed'

const H = 3600
const D = 24 * H
const DAYS = 14
const FIREBASE = 'https://console.firebase.google.com'
const days = Array.from({ length: DAYS }, (_, i) => ago((DAYS - 1 - i) * D))

/** "- - 0.01 0.05": a share a day, ending today; shorter lists start late. */
const shares = (spec: string): Array<number | null> => {
  const known = spec.split(' ').map((s) => (s === '-' ? null : Number(s)))
  return [...Array.from({ length: DAYS - known.length }, () => null), ...known]
}

const told = (by: Told['by'], value: number, age: number): Told => ({
  by,
  value,
  through: ago(age),
})
const crashlytics = (value: number) => told('Crashlytics', value, 4 * 60)

const issue = (spec: string): NewIssue => {
  const [signal, title, location, count] = spec.split('|')
  return {
    id: title,
    title,
    location,
    devices: Number(count),
    signal: signal === 'regressed' ? 'regressed' : 'fresh',
    url: FIREBASE,
  }
}
const event = (spec: string): KeyEvent => {
  const [name, share, before] = spec.split(' ')
  return { name, share: Number(share), before: Number(before) }
}

type Version = Partial<VersionUse> &
  Pick<VersionUse, 'code' | 'name' | 'shares'>
const version = (of: Version): VersionUse => ({ issues: [], events: [], ...of })

const PLAY_FILE = 4 * D
const APPLE_FILE = 3 * D

const shop: AppUse = {
  firebase: true,
  stores: [
    {
      store: 'google_play',
      days,
      versions: [
        version({
          code: 145,
          name: '2.5.0',
          shares: shares('0.004'),
          opened: crashlytics(22),
          crashFree: crashlytics(1),
        }),
        version({
          code: 141,
          name: '2.4.0',
          shares: shares('0.01 0.05 0.19'),
          opened: crashlytics(1780),
          crashFree: crashlytics(0.9914),
          against: { name: '2.3.1', crashFree: 0.9961, devices: 6510 },
          anrs: told('Google Play', 0.0036, D),
          issues: [
            'fresh|StateError: No element|lib/checkout/coupon_field.dart, line 88|9',
            'regressed|PlatformException(sign_in_failed)|lib/auth/google_sign_in.dart, line 41|4',
          ].map(issue),
          events: [
            'view_item 0.612 0.608',
            'add_to_cart 0.124 0.121',
            'begin_checkout 0.058 0.057',
            'purchase 0.021 0.032',
          ].map(event),
        }),
        version({
          code: 140,
          name: '2.3.1',
          shares: shares(
            '- - - - 0.01 0.05 0.2 0.44 0.61 0.7 0.75 0.77 0.76 0.71',
          ),
          opened: crashlytics(6940),
          installed: told('Play Console', 9120, PLAY_FILE),
          crashFree: crashlytics(0.9961),
          anrs: told('Google Play', 0.0038, D),
        }),
        version({
          code: 136,
          name: '2.3.0',
          shares: shares(
            '0.86 0.87 0.88 0.88 0.87 0.84 0.7 0.47 0.31 0.22 0.17 0.13 0.1 0.07',
          ),
          opened: crashlytics(910),
          installed: told('Play Console', 2210, PLAY_FILE),
          crashFree: crashlytics(0.9948),
          anrs: told('Google Play', 0.0041, D),
        }),
        version({
          code: 129,
          name: '2.2.0',
          shares: shares(
            '0.1 0.09 0.09 0.08 0.08 0.07 0.07 0.06 0.05 0.05 0.04 0.04 0.03 0.02',
          ),
          opened: crashlytics(260),
          installed: told('Play Console', 840, PLAY_FILE),
          crashFree: crashlytics(0.9939),
          anrs: told('Google Play', 0.0044, D),
        }),
      ],
    },
    {
      store: 'app_store',
      days,
      versions: [
        version({
          code: 145,
          name: '2.5.0',
          shares: shares('- -'),
          testers: { installs: 18, invited: 25, sessions: 214, crashes: 1 },
        }),
        version({
          code: 141,
          name: '2.4.0',
          shares: shares('0.02 0.06 0.11 0.17'),
          opened: crashlytics(1130),
          crashFree: crashlytics(0.9982),
          against: { name: '2.3.0', crashFree: 0.9979, devices: 5080 },
          events: [
            'view_item 0.633 0.629',
            'add_to_cart 0.151 0.149',
            'begin_checkout 0.071 0.072',
            'purchase 0.044 0.043',
          ].map(event),
        }),
        version({
          code: 135,
          name: '2.3.0',
          shares: shares(
            '0.71 0.76 0.8 0.83 0.85 0.87 0.88 0.89 0.9 0.91 0.9 0.86 0.82 0.77',
          ),
          opened: crashlytics(5210),
          crashFree: crashlytics(0.9979),
        }),
        version({
          code: 128,
          name: '2.2.0',
          shares: shares(
            '0.24 0.2 0.17 0.14 0.12 0.11 0.1 0.09 0.08 0.07 0.07 0.06 0.05 0.04',
          ),
          opened: crashlytics(340),
          crashFree: crashlytics(0.9966),
        }),
      ],
    },
  ],
  sources: [
    {
      id: 'crashlytics',
      title: 'Crashlytics',
      says: 'Active devices, crash-free, new crashes, as last read',
      through: ago(4 * 60),
    },
    {
      id: 'analytics',
      title: 'Firebase Analytics',
      says: 'Key events by version',
      through: ago(5 * H),
    },
    {
      id: 'play',
      title: 'Google Play vitals',
      says: 'ANRs, and the limits Google counts',
      through: ago(D),
    },
    {
      id: 'installs',
      title: 'Play Console reports',
      says: 'Android installs by version',
      through: ago(PLAY_FILE),
    },
    {
      id: 'apple',
      title: 'App Store analytics',
      says: 'iPhone sessions, only who agreed to share',
      through: ago(APPLE_FILE),
    },
  ],
}

/** An app that has no Firebase: what the store alone can say. */
const admin: AppUse = {
  firebase: false,
  stores: [
    {
      store: 'google_play',
      days,
      versions: [
        version({
          code: 89,
          name: '1.8.2',
          shares: shares('0.03 0.03'),
        }),
        version({
          code: 88,
          name: '1.8.1',
          shares: shares('0.09'),
          opened: told('Google Play', 60, D),
          crashFree: told('Google Play', 0.9869, D),
          against: { name: '1.8.0', crashFree: 0.9874, devices: 490 },
          anrs: told('Google Play', 0.002, D),
        }),
        version({
          code: 86,
          name: '1.8.0',
          shares: shares(
            '0.71 0.73 0.76 0.78 0.79 0.8 0.81 0.82 0.83 0.83 0.84 0.84 0.84 0.81',
          ),
          opened: told('Google Play', 520, D),
          crashFree: told('Google Play', 0.9874, D),
          installed: told('Play Console', 1040, PLAY_FILE),
          anrs: told('Google Play', 0.0021, D),
        }),
        version({
          code: 80,
          name: '1.7.4',
          shares: shares(
            '0.29 0.27 0.24 0.22 0.21 0.2 0.19 0.18 0.17 0.17 0.16 0.14 0.13 0.06',
          ),
          opened: told('Google Play', 40, D),
          crashFree: told('Google Play', 0.9917, D),
          installed: told('Play Console', 210, PLAY_FILE),
        }),
      ],
    },
  ],
  sources: [
    {
      id: 'crashlytics',
      title: 'Crashlytics',
      says: 'Active devices, crash-free, new crashes',
      wrong: 'Firebase is not connected',
    },
    {
      id: 'play',
      title: 'Google Play vitals',
      says: 'Crashes, ANRs and daily users',
      through: ago(D),
    },
    {
      id: 'installs',
      title: 'Play Console reports',
      says: 'Android installs by version',
      through: ago(PLAY_FILE),
    },
  ],
}

const NOTHING: AppUse = { firebase: false, stores: [], sources: [] }

export function demoVersionUse(projectId: string): AppUse {
  if (projectId === PROJECT_IDS.flutterShop) return shop
  return projectId === PROJECT_IDS.internalAdmin ? admin : NOTHING
}
