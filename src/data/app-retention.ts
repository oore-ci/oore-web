// How long an app keeps its old builds: as every app does, by its own
// limits, or for good. A limit left empty is the one every app has.
import type {
  EffectiveProjectRetentionResponse,
  RetentionPolicy,
  UpdateProjectRetentionOverrideRequest,
} from '@oore/client/models'
import { bytesOf, TARGETS } from './storage'
import { fileSize } from './files'

const MB = 1024 * 1024

export const FOLLOWS = [
  { id: 'same', title: 'Same as every app' },
  { id: 'own', title: 'By its own limits' },
  { id: 'never', title: 'Never delete' },
] as const

export interface KeepEdit {
  follows: (typeof FOLLOWS)[number]['id']
  /** 0 takes the limit every app has. */
  days: number
  builds: number
  sizeMb: number
  /** The size as stored, which need not be a whole number of MB. */
  sizeWas: number | null | undefined
  target: string
  /** What only the API sets. It is sent back, or saving would erase it. */
  kept: Pick<
    UpdateProjectRetentionOverrideRequest,
    'artifact_ttl_days' | 'keep_statuses'
  >
}

export function keepEdit(now: EffectiveProjectRetentionResponse): KeepEdit {
  const own = now.override_fields
  return {
    follows: now.has_override
      ? own?.enabled === false
        ? 'never'
        : 'own'
      : 'same',
    days: own?.max_age_days ?? 0,
    builds: own?.max_builds_per_project ?? 0,
    sizeMb: Math.round((own?.max_artifact_size_bytes ?? 0) / MB),
    sizeWas: own?.max_artifact_size_bytes,
    target: now.effective.cleanup_target,
    kept: {
      ...(own?.artifact_ttl_days && {
        artifact_ttl_days: own.artifact_ttl_days,
      }),
      ...(own?.keep_statuses && { keep_statuses: own.keep_statuses }),
    },
  }
}

/** What is sent for it; nothing takes the app's own limits away. */
export function keepBody(
  edit: KeepEdit,
): UpdateProjectRetentionOverrideRequest | undefined {
  if (edit.follows === 'same') return undefined
  if (edit.follows === 'never') {
    // Its own expiry deletes files even while the limits are off.
    const { keep_statuses } = edit.kept
    return { ...(keep_statuses && { keep_statuses }), enabled: false }
  }
  return {
    ...edit.kept,
    enabled: true,
    max_age_days: edit.days || null,
    max_builds_per_project: edit.builds || null,
    max_artifact_size_bytes: bytesOf(edit.sizeMb, edit.sizeWas),
    cleanup_target: TARGETS.find((each) => each.id === edit.target)?.id,
  }
}

/** "Files go after 30 days, or past 100 builds or 5 GB". */
function limits(policy: RetentionPolicy): string {
  const what = policy.cleanup_target === 'full' ? 'Builds' : 'Files'
  const after = policy.max_age_days
    ? `${what} go after ${policy.max_age_days} ${policy.max_age_days === 1 ? 'day' : 'days'}`
    : undefined
  const past = [
    policy.max_builds_per_project &&
      `${policy.max_builds_per_project} ${policy.max_builds_per_project === 1 ? 'build' : 'builds'}`,
    policy.max_artifact_size_bytes && fileSize(policy.max_artifact_size_bytes),
  ]
    .filter(Boolean)
    .join(' or ')
  if (!past) return after ?? 'Nothing is deleted'
  return after ? `${after}, or past ${past}` : `${what} go past ${past}`
}

export function keepLine(now: EffectiveProjectRetentionResponse): string {
  if (!now.effective.enabled) return 'Nothing is deleted'
  const line = limits(now.effective)
  return now.has_override ? line : `${line}, as in every app`
}
