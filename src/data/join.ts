// Adding a runner: install Oore on the machine, then join it with a code that
// works once. Two short commands, as each does one thing.
import type { Health } from './updates'

export type Machine = 'mac' | 'linux'

/** The daemon takes plain http from its own machine by number only. */
const reachable = (origin: string) =>
  origin.replace('//localhost', '//127.0.0.1').replace(/\/+$/, '')

/** The same channel, so that the runner knows what this Oore asks of it. */
export function installCommand(channel: Health['channel']): string {
  const shell =
    channel === 'alpha' || channel === 'beta'
      ? `OORE_CHANNEL=${channel} bash`
      : 'bash'
  return `curl -fsSL https://oore.build/install | ${shell}`
}

export const joinCommand = (origin: string, code: string): string =>
  `~/.oore/bin/oore runner join ${reachable(origin)} ${code}`

export const RUNS_ON = {
  mac: 'runs_on: macos',
  linux: 'runs_on: linux',
} satisfies Record<Machine, string>

export const BUILDS = {
  mac: 'Builds iOS and Android',
  linux: 'Builds Android',
} satisfies Record<Machine, string>

export const HERE = 'This address only works on the computer Oore runs on'
export const ONCE = 'The code works once, for an hour'
