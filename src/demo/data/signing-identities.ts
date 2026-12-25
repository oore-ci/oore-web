import type {
  PipelineWorkflowSettings,
  SigningIdentity,
} from '@oore/client/models'
import { DAY, PIPELINE_IDS, PROJECT_IDS, ago } from '../seed'

export const SIGNING_IDENTITY_IDS = {
  shopRelease: 'sid-demo-shop-release',
  coinUpload: 'sid-demo-coin-upload',
  coinAdhoc: 'sid-demo-coin-adhoc',
  coinAppStore: 'sid-demo-coin-app-store',
} as const

const TEAM_ID = 'A1B2C3D4E5'
const UUID_PREFIX = '8f1c2a7e-4b1d-4d7e-9c55-1a2b3c4d5e'

const keystore = (
  id: string,
  project_id: string,
  name: string,
  filename: string,
  createdDays: number,
  updatedDays = createdDays,
): SigningIdentity => ({
  id,
  project_id,
  name,
  kind: 'android_keystore',
  filename,
  key_alias: 'upload',
  created_at: ago(createdDays * DAY),
  updated_at: ago(updatedDays * DAY),
})

const iosDist = (
  id: string,
  name: string,
  export_method: 'ad_hoc' | 'app_store',
  updatedDays: number,
  profileExpDays: number,
  label: string,
  uuids: readonly [string, string],
): SigningIdentity => ({
  id,
  project_id: PROJECT_IDS.nativePayments,
  name,
  kind: 'ios_distribution',
  filename: 'coin-distribution.p12',
  team_id: TEAM_ID,
  export_method,
  expires_at: ago(-300 * DAY),
  profiles: [
    {
      bundle_id: 'com.acme.coin',
      profile_name: `Coin ${label}`,
      profile_uuid: `${UUID_PREFIX}${uuids[0]}`,
      expires_at: ago(-profileExpDays * DAY),
    },
    {
      bundle_id: 'com.acme.coin.widgets',
      profile_name: `Coin Widgets ${label}`,
      profile_uuid: `${UUID_PREFIX}${uuids[1]}`,
      expires_at: ago(-profileExpDays * DAY),
    },
  ],
  created_at: ago(45 * DAY),
  updated_at: ago(updatedDays * DAY),
})

export const demoSigningIdentities: Array<SigningIdentity> = [
  keystore(
    SIGNING_IDENTITY_IDS.shopRelease,
    PROJECT_IDS.flutterShop,
    'android-release-keystore',
    'release.keystore',
    90,
    10,
  ),
  keystore(
    SIGNING_IDENTITY_IDS.coinUpload,
    PROJECT_IDS.nativePayments,
    'coin-upload',
    'coin-upload.jks',
    60,
  ),
  iosDist(
    SIGNING_IDENTITY_IDS.coinAdhoc,
    'coin-adhoc',
    'ad_hoc',
    12,
    21,
    'Ad Hoc',
    ['01', '02'],
  ),
  iosDist(
    SIGNING_IDENTITY_IDS.coinAppStore,
    'coin-app-store',
    'app_store',
    45,
    300,
    'App Store',
    ['03', '04'],
  ),
]

export const demoWorkflowSettings = {
  [PIPELINE_IDS.paymentsAll]: [
    {
      workflow: 'adhoc',
      ios_identity_id: SIGNING_IDENTITY_IDS.coinAdhoc,
      publish_enabled: false,
      updated_at: ago(3 * DAY),
    },
    { workflow: 'release', approval_required: true, updated_at: ago(3 * DAY) },
  ],
} satisfies Partial<Record<string, Array<PipelineWorkflowSettings>>>

export const profile = (
  build_type: 'debug' | 'release',
  identity?: readonly [string, string],
) => {
  const base = {
    build_type,
    enabled: Boolean(identity),
    has_keystore: false,
    has_store_password: false,
    has_key_password: false,
  }
  return identity
    ? {
        ...base,
        identity_id: identity[0],
        identity_name: identity[1],
        updated_at: ago(10 * DAY),
      }
    : base
}

/** What two pipelines saved before their files said how they sign. */
export const demoIosSigning = {
  [PIPELINE_IDS.shopIos]: { enabled: true },
  [PIPELINE_IDS.paymentsAll]: {
    enabled: true,
    identity_id: SIGNING_IDENTITY_IDS.coinAppStore,
    shared_api_key_id: 'asc-key-example-team',
  },
}

export const demoAndroidSigning = {
  [PIPELINE_IDS.shopAndroid]: {
    pipeline_id: PIPELINE_IDS.shopAndroid,
    debug: profile('debug'),
    release: profile('release', [
      SIGNING_IDENTITY_IDS.shopRelease,
      'android-release-keystore',
    ]),
  },
  [PIPELINE_IDS.paymentsAll]: {
    pipeline_id: PIPELINE_IDS.paymentsAll,
    debug: profile('debug'),
    release: profile('release', [
      SIGNING_IDENTITY_IDS.coinUpload,
      'coin-upload',
    ]),
  },
  [PIPELINE_IDS.adminAndroid]: {
    pipeline_id: PIPELINE_IDS.adminAndroid,
    debug: profile('debug'),
    release: profile('release'),
  },
}
