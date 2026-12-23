// A runner in words: the machine, how busy it is, and what stops it from
// building. The daemon passes on what the runner reports about itself.
import type {
  BuildPlatform,
  ListRunnersResponse,
  Runner,
  RunnerToolchainCheck,
} from '@oore/client/models'
import * as v from 'valibot'
import { fileSize } from './files'
import { ago } from './time'

const reported = v.object({
  os: v.optional(v.string()),
  os_name: v.optional(v.string()),
  os_version: v.optional(v.string()),
  chip: v.optional(v.string()),
  arch: v.optional(v.string()),
  memory_gb: v.optional(v.number()),
  version: v.optional(v.string()),
  caches: v.optional(v.object({ total_bytes: v.number() })),
})

function about(runner: Pick<Runner, 'capabilities'>) {
  const parsed = v.safeParse(reported, runner.capabilities)
  return parsed.success ? parsed.output : {}
}

const MAC_ONLY = new Set(['ios', 'macos'])

function isMac(runner: Pick<Runner, 'capabilities'>): boolean {
  const os = about(runner).os
  return os === undefined || os === 'macos'
}

/** "M2 Ultra · macOS 15.3 · 64 GB", from what the runner reported. */
export function machine(runner: Pick<Runner, 'capabilities'>): string {
  const told = about(runner)
  const system =
    told.os_name ??
    (told.os === 'macos' && told.os_version
      ? `macOS ${told.os_version}`
      : [told.os, told.os_version].filter(Boolean).join(' '))
  return [
    told.chip ?? told.arch,
    system,
    told.memory_gb ? `${told.memory_gb} GB` : undefined,
  ]
    .filter(Boolean)
    .join(' · ')
}

export function runnerVersion(
  runner: Pick<Runner, 'capabilities'>,
): string | undefined {
  return about(runner).version
}

export function cacheSize(
  runner: Pick<Runner, 'capabilities' | 'metrics'>,
): string | undefined {
  const bytes = about(runner).caches?.total_bytes ?? runner.metrics?.cache_bytes
  return bytes === null || bytes === undefined ? undefined : fileSize(bytes)
}

/**
 * Build tools that did not pass. A tool only a Mac can have is not a fault
 * on another machine.
 */
export function toolTroubles(
  runner: Pick<Runner, 'capabilities' | 'toolchain'>,
): Array<RunnerToolchainCheck> {
  const mac = isMac(runner)
  return (runner.toolchain ?? []).filter((check) => {
    if (check.status === 'ok') return false
    const platforms = check.platforms ?? []
    const macOnly =
      platforms.length > 0 &&
      platforms.every((platform) => MAC_ONLY.has(platform))
    return mac || !macOnly
  })
}

export function toolLine(check: RunnerToolchainCheck): string {
  return check.status === 'missing' ? `${check.label} is missing` : check.label
}

/** A fix that ends like a sentence is advice; anything else is a command. */
export function isCommand(fix: string): boolean {
  return !/[.)]$/.test(fix.trim())
}

function online(runner: Pick<Runner, 'status'>): boolean {
  return runner.status !== 'offline'
}

/** Machines that came up and were not here before: "mac-mini-2 is online". */
export function cameUp(
  before: ReadonlyArray<Pick<Runner, 'id'>>,
  now: ReadonlyArray<Pick<Runner, 'id' | 'name' | 'status'>>,
): Array<string> {
  const known = new Set(before.map(({ id }) => id))
  return now
    .filter((runner) => online(runner) && !known.has(runner.id))
    .map(({ name }) => `${name} is online`)
}

function freeDisk(runner: Pick<Runner, 'metrics'>): string | undefined {
  return runner.metrics
    ? `${fileSize(runner.metrics.disk_free_bytes)} free`
    : undefined
}

/** What is wrong with a runner that is up, most pressing first. */
export function runnerTrouble(runner: Runner): string | undefined {
  if (!online(runner)) return undefined
  if (runner.disk_pressure) return 'Disk is low'
  const missing = toolTroubles(runner).filter(
    (check) => check.status === 'missing',
  )
  if (missing.length === 0) return undefined
  return missing.length === 1
    ? toolLine(missing[0])
    : `${missing.length} build tools are missing`
}

/** How a list draws a runner. An offline runner is quiet, not broken. */
export function runnerState(
  runner: Runner,
): 'bad' | 'need' | 'ok' | 'run' | 'skip' | 'wait' {
  if (!online(runner)) return 'skip'
  if (runner.disk_pressure === 'critical') return 'bad'
  if (runnerTrouble(runner)) return 'need'
  if (runner.status === 'busy') return 'run'
  return runner.status === 'draining' ? 'wait' : 'ok'
}

/** "Building", "Offline 2h ago", "Finishing its builds". */
export function runnerStatus(runner: Runner, nowSeconds: number): string {
  switch (runner.status) {
    case 'online':
      return 'Online'
    case 'busy':
      return 'Building'
    case 'draining':
      return 'Finishing its builds'
    case 'offline':
      return runner.last_heartbeat_at
        ? `Offline, seen ${ago(nowSeconds - runner.last_heartbeat_at)}`
        : 'Never connected'
  }
}

/** A machine's status as a badge. Offline is red, as builds may wait for it. */
export const RUNNER_LOOK = {
  online: 'ok',
  busy: 'run',
  draining: 'need',
  offline: 'bad',
} as const

export function runnerWord(runner: Pick<Runner, 'status'>): string {
  return {
    online: 'Online',
    busy: 'Busy',
    draining: 'Draining',
    offline: 'Offline',
  }[runner.status]
}

/** The platforms no missing tool stands in the way of. */
export function canBuild(
  runner: Pick<Runner, 'capabilities' | 'status' | 'toolchain'>,
): string {
  if (!online(runner)) return 'Nothing while offline'
  const checks = runner.toolchain ?? []
  if (checks.length === 0) return 'Not reported'
  const stopped = (platform: BuildPlatform) =>
    checks.some(
      (check) =>
        check.status === 'missing' &&
        (!check.platforms?.length || check.platforms.includes(platform)),
    )
  const able = [
    stopped('android') ? undefined : 'Android',
    ...(isMac(runner)
      ? [
          stopped('ios') ? undefined : 'iOS',
          stopped('macos') ? undefined : 'macOS',
        ]
      : []),
  ].filter(Boolean)
  return able.length > 0 ? able.join(', ') : 'Nothing yet'
}

/** Every label a pipeline can ask for: "arm64, macos, release". */
export function allLabels(
  runner: Pick<Runner, 'custom_labels' | 'labels'>,
): string {
  return [
    ...new Set([...(runner.labels ?? []), ...(runner.custom_labels ?? [])]),
  ].join(', ')
}

/** Every machine by name: the question the sidebar and Runners share. */
export const ALL_RUNNERS = {
  limit: 200,
  sort: 'name',
  direction: 'asc',
} as const

/** One word on a machine, where a word is all there is room for. */
export function standsAt(runner: Runner): string {
  if (online(runner) && runner.disk_pressure === 'critical') return 'Disk low'
  return {
    online: 'Free',
    busy: 'Building',
    draining: 'Finishing',
    offline: 'Offline',
  }[runner.status]
}

/** "CPU 42% · Memory 59% · 412.00 GB free", while the runner is up. */
export function load(runner: Runner): string | undefined {
  const metrics = runner.metrics
  if (!metrics || !online(runner)) return undefined
  const memory =
    metrics.memory_total_bytes > 0
      ? Math.round(
          (metrics.memory_used_bytes / metrics.memory_total_bytes) * 100,
        )
      : 0
  return [
    `CPU ${Math.round(metrics.cpu_percent)}%`,
    `Memory ${memory}%`,
    freeDisk(runner),
  ]
    .filter(Boolean)
    .join(' · ')
}

export interface Load {
  label: string
  /** 0 to 1. */
  share: number
  text: string
  end?: string
  bad: boolean
}

/** Past this much of a disk in use, builds start to fail for want of room. */
const CROWDED = 0.9

/** How full the runner is, while it is up: what a Meter draws. */
export function loads(runner: Runner): Array<Load> {
  const metrics = runner.metrics
  if (!metrics || !online(runner)) return []
  const memory = metrics.memory_used_bytes / (metrics.memory_total_bytes || 1)
  const disk =
    1 - metrics.disk_free_bytes / (metrics.disk_total_bytes || Infinity)
  return [
    {
      label: 'CPU',
      share: metrics.cpu_percent / 100,
      text: `${Math.round(metrics.cpu_percent)}%`,
      bad: false,
    },
    {
      label: 'Memory',
      share: memory,
      text: `${Math.round(memory * 100)}%`,
      end: `of ${fileSize(metrics.memory_total_bytes)}`,
      bad: false,
    },
    {
      label: 'Disk',
      share: disk,
      text: `${Math.round(disk * 100)}%`,
      end: freeDisk(runner),
      bad: Boolean(runner.disk_pressure) || disk > CROWDED,
    },
  ]
}

function builds(count: number): string {
  return count === 1 ? '1 build' : `${count} builds`
}

/** The whole fleet in a line: "2 of 3 online · 4 builds waiting". */
export function fleet(listed: ListRunnersResponse): string {
  const waiting = listed.queued_total ?? 0
  return [
    `${listed.online_total} of ${listed.total} online`,
    waiting > 0 ? `${builds(waiting)} waiting` : undefined,
  ]
    .filter(Boolean)
    .join(' · ')
}

/** Builds no online runner can take, because of the labels they ask for. */
export function unmatched(listed: ListRunnersResponse): string | undefined {
  const count = listed.unmatched_queued_total ?? 0
  if (count === 0) return undefined
  return `${builds(count)} ${count === 1 ? 'needs' : 'need'} labels no online runner has`
}

/** Labels as typed in a field: "release, gpu". */
export function labelsText(runner: Pick<Runner, 'custom_labels'>): string {
  return (runner.custom_labels ?? []).join(', ')
}

export function labelsFrom(text: string): Array<string> {
  return [
    ...new Set(
      text
        .split(/[\s,]+/)
        .map((label) => label.trim())
        .filter(Boolean),
    ),
  ]
}
