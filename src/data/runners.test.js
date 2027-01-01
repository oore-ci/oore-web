import { describe, expect, test } from 'bun:test'
import {
  cameUp,
  canBuild,
  cacheSize,
  fleet,
  isCommand,
  labelsFrom,
  machine,
  runnerState,
  runnerStatus,
  runnerTrouble,
  toolTroubles,
  unmatched,
} from './runners'

const NOW = 1_800_000_000
const GIB = 1024 ** 3
const runner = (over) => ({
  name: 'mac-studio',
  status: 'online',
  capabilities: {
    os: 'macos',
    os_version: '15.3',
    chip: 'M2 Ultra',
    memory_gb: 64,
  },
  toolchain: [],
  ...over,
})
const xcode = {
  id: 'xcode',
  label: 'Xcode',
  platforms: ['ios', 'macos'],
  status: 'missing',
}

describe('a runner in words', () => {
  test('the machine, from what it reported', () => {
    expect(machine(runner({}))).toBe('M2 Ultra · macOS 15.3 · 64 GB')
    expect(
      machine({
        capabilities: {
          os: 'linux',
          os_name: 'Ubuntu 24.04.1 LTS',
          arch: 'x86_64',
        },
      }),
    ).toBe('x86_64 · Ubuntu 24.04.1 LTS')
    expect(machine({ capabilities: { memory_gb: 'lots' } })).toBe('')
    expect(
      cacheSize(runner({ capabilities: { caches: { total_bytes: 2 * GIB } } })),
    ).toBe('2 GB')
  })

  test('a Mac-only tool is no fault on Linux', () => {
    expect(toolTroubles(runner({ toolchain: [xcode] }))).toEqual([xcode])
    expect(
      toolTroubles(
        runner({ capabilities: { os: 'linux' }, toolchain: [xcode] }),
      ),
    ).toEqual([])
  })

  test('what is wrong, and how a list draws it', () => {
    const broken = runner({ toolchain: [xcode] })
    expect(runnerTrouble(broken)).toBe('Xcode is missing')
    expect(runnerState(broken)).toBe('need')
    const full = runner({
      disk_pressure: 'critical',
      metrics: { disk_free_bytes: 12 * GIB },
    })
    expect(runnerTrouble(full)).toBe('Disk is low')
    expect(runnerState(full)).toBe('bad')
    const away = runner({ status: 'offline', toolchain: [xcode] })
    expect(runnerTrouble(away)).toBeUndefined()
    expect(runnerState(away)).toBe('skip')
    expect(canBuild(away)).toBe('Nothing while offline')
    expect(runnerState(runner({ status: 'busy' }))).toBe('run')
    expect(runnerState(runner({}))).toBe('ok')
  })

  test('status', () => {
    expect(
      runnerStatus(
        runner({ status: 'offline', last_heartbeat_at: NOW - 7200 }),
        NOW,
      ),
    ).toBe('Offline, seen 2h ago')
    expect(runnerStatus(runner({ status: 'offline' }), NOW)).toBe(
      'Never connected',
    )
  })

  test('the fleet, labels and fixes', () => {
    expect(fleet({ online_total: 2, total: 3, queued_total: 4 })).toBe(
      '2 of 3 online · 4 builds waiting',
    )
    expect(fleet({ online_total: 1, total: 1 })).toBe('1 of 1 online')
    expect(unmatched({ unmatched_queued_total: 1 })).toBe(
      '1 build needs labels no online runner has',
    )
    const none = { online_total: 0, unmatched_queued_total: 2 }
    expect(unmatched({ ...none, total: 0 })).toBe(
      '2 builds waiting for a runner',
    )
    expect(unmatched({ ...none, total: 3 })).toBe('No runner is online')
    expect(unmatched({})).toBeUndefined()
    expect(labelsFrom('release, gpu  release')).toEqual(['release', 'gpu'])
    expect(isCommand('brew install cocoapods')).toBe(true)
    expect(isCommand('Add a macOS runner for iOS builds.')).toBe(false)
  })
})

test('a machine is greeted once, when it first comes up', () => {
  const mini = { id: '2', name: 'mac-mini-2', status: 'online' }
  expect(cameUp([{ id: '1' }], [mini])).toEqual(['mac-mini-2 is online'])
  expect(cameUp([mini], [mini])).toEqual([])
  expect(cameUp([], [{ ...mini, status: 'offline' }])).toEqual([])
})
