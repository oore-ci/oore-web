// Adding a runner: one line, run on the machine, that installs Oore there and
// joins it with a code that works once.
import type { Health } from './updates'

const INSTALL = 'curl -fsSL https://oore.build/install'

/** The daemon takes plain http from its own machine by number only. */
const reachable = (origin: string) =>
  origin.replace('//localhost', '//127.0.0.1').replace(/\/+$/, '')

export function joinCommand(
  origin: string,
  code: string,
  channel: Health['channel'],
): string {
  // The same channel, so that the runner knows what this Oore asks of it.
  const shell =
    channel === 'alpha' || channel === 'beta'
      ? `OORE_CHANNEL=${channel} bash`
      : 'bash'
  return `${INSTALL} | ${shell} && ~/.oore/bin/oore runner join ${reachable(origin)} ${code}`
}

const BUILDS = 'A Mac builds iOS and Android. Linux builds Android.'
const HERE = 'This address only works on the computer Oore runs on.'

export const joinSays = (loopback: boolean): string =>
  loopback ? `${BUILDS} ${HERE}` : BUILDS
