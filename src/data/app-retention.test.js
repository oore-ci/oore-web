import { expect, test } from 'bun:test'
import { keepBody, keepEdit, keepLine } from './app-retention'

const policy = {
  enabled: true,
  max_age_days: 30,
  max_builds_per_project: 100,
  max_artifact_size_bytes: 5 * 1024 ** 3,
  cleanup_target: 'artifacts_only',
  keep_statuses: [],
  dry_run: false,
  cleanup_interval_secs: 3600,
}

test('an app says what becomes of its old builds', () => {
  const same = { effective: policy, has_override: false }
  expect(keepLine(same)).toBe(
    'Files go after 30 days, or past 100 builds or 5 GB, as in every app',
  )
  const own = {
    effective: { ...policy, max_age_days: 1, max_builds_per_project: null },
    has_override: true,
  }
  expect(keepLine(own)).toBe('Files go after 1 day, or past 5 GB')
  expect(
    keepLine({ effective: { ...policy, enabled: false }, has_override: true }),
  ).toBe('Nothing is deleted')
})

test('the form sends its own limits, none, or takes them away', () => {
  const edit = keepEdit({
    effective: policy,
    has_override: true,
    override_fields: { project_id: 'p', enabled: true, max_age_days: 90 },
  })
  expect(edit).toEqual({
    follows: 'own',
    days: 90,
    builds: 0,
    sizeMb: 0,
    target: 'artifacts_only',
    kept: {},
  })
  expect(keepBody(edit)).toEqual({
    enabled: true,
    max_age_days: 90,
    max_builds_per_project: null,
    max_artifact_size_bytes: null,
    cleanup_target: 'artifacts_only',
  })
  expect(keepBody({ ...edit, follows: 'never' })).toEqual({ enabled: false })
  expect(keepBody({ ...edit, follows: 'same' })).toBeUndefined()
})

test('saving keeps what only the API sets', () => {
  const kept = { artifact_ttl_days: 7, keep_statuses: ['failed'] }
  const edit = keepEdit({
    effective: policy,
    has_override: true,
    override_fields: { project_id: 'p', enabled: true, ...kept },
  })
  expect(keepBody({ ...edit, days: 10 })).toMatchObject({
    ...kept,
    max_age_days: 10,
  })
  // An expiry of its own would still delete what is kept for good.
  expect(keepBody({ ...edit, follows: 'never' })).toEqual({
    keep_statuses: ['failed'],
    enabled: false,
  })
})
