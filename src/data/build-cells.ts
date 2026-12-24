// What a list says about a build, a cell at a time: its state in a word, what
// it was built from, how long it ran and who started it.
import type { Build, BuildPlatform, BuildStatus } from '@oore/client/models'
import * as v from 'valibot'
// The file itself, not the kit's index: this module also runs in tests.
import { took } from '../kit/took'
import { BLOCK_REASON, inWords, isGoing } from './builds'
import { platformName } from './pipelines'
import type { Named } from './users'

const STATUS = {
  queued: 'Queued',
  scheduled: 'Scheduled',
  assigned: 'Starting',
  running: 'Running',
  succeeded: 'Succeeded',
  failed: 'Failed',
  timed_out: 'Timed out',
  canceled: 'Canceled',
  expired: 'Expired',
} satisfies Record<BuildStatus, string>

/** A build's state in a word or two, for its badge. */
export const statusWord = (build: Pick<Build, 'status'>): string =>
  STATUS[build.status]

/** What holds a build that has not begun, or took the place of one. */
export function statusNote(build: Build): string | undefined {
  if (isGoing(build)) {
    if (build.runner_policy_block_reason) {
      return BLOCK_REASON[build.runner_policy_block_reason]
    }
    return build.approval?.state === 'pending' ? 'Awaiting approval' : undefined
  }
  if (build.approval?.state === 'rejected') return 'Rejected'
  return build.superseded_by
    ? `Replaced by #${build.superseded_by.build_number}`
    : undefined
}

/** "2.5.1 (146)", once the build knows. */
export function versionText(build: Build): string | undefined {
  if (!build.version_name) return undefined
  return build.version_code
    ? `${build.version_name} (${build.version_code})`
    : build.version_name
}

const SHA = 7

export const shortSha = (build: Build): string | undefined =>
  build.commit_sha?.slice(0, SHA)

export const branchOf = (build: Build): string | undefined =>
  build.branch ?? build.trigger_ref ?? undefined

const sentence = (text: string) => `${text[0].toUpperCase()}${text.slice(1)}`

/** How it was started: "Tag push", "Manual", "API". */
export function startedBy(build: Build): string {
  const how = inWords(build.trigger_event ?? build.trigger_type)
  return how === 'api' ? 'API' : sentence(how)
}

/**
 * How it was started and by whom: "Manual · Morgan Lee". A push by the author
 * of the commit does not name them twice.
 */
export function startedLine(build: Build, named: Named): string {
  const by = build.trigger_actor && named(build.trigger_actor)
  const author = build.commit_author && named(build.commit_author)
  const pushed = ['push', 'tag_push'].includes(build.trigger_event ?? '')
  return [startedBy(build), !(pushed && by === author) && by]
    .filter(Boolean)
    .join(' · ')
}

/** Its pipeline, with the workflow where that has a name. */
export const laneOf = (build: Build): string =>
  [build.context?.pipeline_name, build.workflow].filter(Boolean).join(' · ')

/** "16m 0s", once it has ended. */
export function ranText(build: Build): string | undefined {
  return build.started_at && build.finished_at
    ? took((build.finished_at - build.started_at) * 1000)
    : undefined
}

const named = v.fallback(
  v.array(v.picklist(['android', 'ios', 'macos'] satisfies BuildPlatform[])),
  [],
)
const kept = v.fallback(v.object({ platforms: named }), { platforms: [] })
const snapshotSchema = v.object({
  selected_platforms: named,
  ui_execution_config: kept,
  execution_config: kept,
  platforms: named,
})

/** The platforms it builds for, by name: "Android, iOS". */
export function platformsText(build: Build): string | undefined {
  const read = v.safeParse(snapshotSchema, {
    ...build.config_snapshot,
  })
  if (!read.success) return undefined
  const found = [
    read.output.selected_platforms,
    read.output.ui_execution_config.platforms,
    read.output.execution_config.platforms,
    read.output.platforms,
  ].find((each) => each.length > 0)
  return found && [...new Set(found)].map(platformName).join(', ')
}
