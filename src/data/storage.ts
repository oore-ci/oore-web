// Where build files are kept and when old ones are cleared: the two
// answers the Storage page edits as one form.
import type {
  ArtifactStorageProvider,
  ArtifactStorageSettings,
  RetentionCleanupSummary,
  RetentionCleanupTarget,
  RetentionPolicy,
  UpdateArtifactStorageSettingsRequest,
  UpdateRetentionPolicyRequest,
} from '@oore/client/models'
import { fileSize } from './files'
import { ago } from './time'
import type { Wrong } from './wrong'

const MB = 1024 * 1024
const GB = 1024 * MB

export const PROVIDERS: Array<{ id: ArtifactStorageProvider; title: string }> =
  [
    { id: 'local', title: 'Local disk' },
    { id: 's3', title: 'Amazon S3' },
    { id: 'r2', title: 'Cloudflare R2' },
    { id: 'disabled', title: 'Off' },
  ]

export const TARGETS: Array<{ id: RetentionCleanupTarget; title: string }> = [
  { id: 'artifacts_only', title: 'Artifacts only' },
  { id: 'full', title: 'Builds and artifacts' },
]

export const INTERVALS = [
  { id: '1800', title: 'Every 30 minutes' },
  { id: '3600', title: 'Hourly' },
  { id: '21600', title: 'Every 6 hours' },
  { id: '86400', title: 'Daily' },
]

export const KEPT = [
  { id: 'succeeded', title: 'Succeeded' },
  { id: 'failed', title: 'Failed' },
  { id: 'canceled', title: 'Canceled' },
  { id: 'timed_out', title: 'Timed out' },
]

/** The form. A limit of 0 means there is none. */
export interface StorageEdit {
  provider: ArtifactStorageProvider
  folder: string
  bucket: string
  region: string
  endpoint: string
  /** Typed only to replace the stored keys. */
  accessKey: string
  secretKey: string
  cleans: boolean
  maxAgeDays: number
  maxBuilds: number
  maxSizeGb: number
  target: RetentionCleanupTarget
  every: string
  keeps: Array<string>
  reportOnly: boolean
  /** What the page cannot show whole. It is sent back, or saving erases it. */
  kept: Pick<RetentionPolicy, 'artifact_ttl_days' | 'max_artifact_size_bytes'>
}

/** A size in MB as bytes. Untouched, it is sent back as it was stored. */
export function bytesOf(
  mb: number,
  before: number | null | undefined,
): number | null {
  return Math.round((before ?? 0) / MB) === mb
    ? (before ?? null)
    : mb * MB || null
}

/** Bytes as GB, to two decimals. No limit is 0. */
export const gbOf = (bytes: number | null | undefined): number =>
  Math.round(((bytes ?? 0) / GB) * 100) / 100

/** A size in GB as bytes. Untouched, it is sent back as it was stored. */
export function fromGb(
  gb: number,
  before: number | null | undefined,
): number | null {
  return gbOf(before) === gb ? (before ?? null) : Math.round(gb * GB) || null
}

export function storageEdit(
  settings: ArtifactStorageSettings,
  policy: RetentionPolicy,
): StorageEdit {
  return {
    provider: settings.provider,
    folder: settings.local_base_dir ?? '',
    bucket: settings.s3_bucket ?? '',
    region: settings.s3_region ?? '',
    endpoint: settings.s3_endpoint ?? '',
    accessKey: '',
    secretKey: '',
    cleans: policy.enabled,
    maxAgeDays: policy.max_age_days ?? 0,
    maxBuilds: policy.max_builds_per_project ?? 0,
    maxSizeGb: gbOf(policy.max_artifact_size_bytes),
    target: policy.cleanup_target,
    every: String(policy.cleanup_interval_secs),
    keeps: [...policy.keep_statuses].sort(),
    reportOnly: policy.dry_run,
    kept: {
      artifact_ttl_days: policy.artifact_ttl_days,
      max_artifact_size_bytes: policy.max_artifact_size_bytes,
    },
  }
}

/** Saved as one: a key is for one bucket. */
export const LOCATION = [
  'provider',
  'folder',
  'bucket',
  'region',
  'endpoint',
  'accessKey',
  'secretKey',
] as const satisfies ReadonlyArray<keyof StorageEdit>

const CLEANUP = [
  'cleans',
  'maxAgeDays',
  'maxBuilds',
  'maxSizeGb',
  'target',
  'every',
  'keeps',
  'reportOnly',
] as const satisfies ReadonlyArray<keyof StorageEdit>

function differs(
  before: StorageEdit,
  now: StorageEdit,
  keys: ReadonlyArray<Exclude<keyof StorageEdit, 'kept'>>,
): number {
  return keys.filter((key) => String(before[key]) !== String(now[key])).length
}

/** How many settings differ, in each of the two answers. */
export function unsaved(before: StorageEdit, now: StorageEdit) {
  return {
    location: differs(before, now, LOCATION),
    cleanup: differs(before, now, CLEANUP),
  }
}

export function usesBucket(provider: ArtifactStorageProvider): boolean {
  return provider === 's3' || provider === 'r2'
}

/** What a location cannot work without, said before anything is sent. */
export function storageError(
  edit: StorageEdit,
  stored: Pick<
    ArtifactStorageSettings,
    'has_access_key_id' | 'has_secret_access_key'
  >,
): Wrong<StorageEdit> | undefined {
  if (!usesBucket(edit.provider)) return undefined
  if (edit.bucket.trim() === '') return ['bucket', 'Type the bucket']
  if (edit.provider === 'r2' && edit.endpoint.trim() === '') {
    return ['endpoint', 'Type the endpoint']
  }
  if (!stored.has_access_key_id && edit.accessKey.trim() === '') {
    return ['accessKey', 'Paste the access key ID']
  }
  return !stored.has_secret_access_key && edit.secretKey.trim() === ''
    ? ['secretKey', 'Paste the secret access key']
    : undefined
}

export function locationBody(
  edit: StorageEdit,
): UpdateArtifactStorageSettingsRequest {
  if (edit.provider === 'local') {
    return { provider: 'local', local_base_dir: edit.folder.trim() || null }
  }
  if (!usesBucket(edit.provider)) return { provider: edit.provider }
  return {
    provider: edit.provider,
    s3_bucket: edit.bucket.trim() || null,
    s3_region: edit.region.trim() || null,
    s3_endpoint: edit.endpoint.trim() || null,
    access_key_id: edit.accessKey.trim() || undefined,
    secret_access_key: edit.secretKey.trim() || undefined,
  }
}

export function cleanupBody(edit: StorageEdit): UpdateRetentionPolicyRequest {
  return {
    enabled: edit.cleans,
    max_age_days: edit.maxAgeDays || null,
    max_builds_per_project: edit.maxBuilds || null,
    max_artifact_size_bytes: fromGb(
      edit.maxSizeGb,
      edit.kept.max_artifact_size_bytes,
    ),
    artifact_ttl_days: edit.kept.artifact_ttl_days,
    cleanup_target: edit.target,
    cleanup_interval_secs: Number(edit.every),
    keep_statuses: edit.keeps,
    dry_run: edit.reportOnly,
  }
}

/** "Last run 1h ago · 3 builds, 1.00 GB freed". */
export function lastRun(
  summary: RetentionCleanupSummary | null | undefined,
  nowSeconds: number,
): string | undefined {
  if (!summary) return undefined
  const builds =
    summary.builds_expired === 1
      ? '1 build'
      : `${summary.builds_expired} builds`
  const freed = `${fileSize(summary.bytes_reclaimed)} ${summary.dry_run ? 'would be freed' : 'freed'}`
  return `Last run ${ago(nowSeconds - summary.ran_at)} · ${builds}, ${freed}`
}
