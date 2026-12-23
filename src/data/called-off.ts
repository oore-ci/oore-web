// Why a build that did not run to its end did not: who stopped it, what
// replaced it, or that its files are gone.
import type { Build, BuildEvent } from '@oore/client/models'
import { ranFor } from './pace'
import { span } from './time'

/** What the daemon writes when a person or a newer build did it. */
const PLAIN = /^(?:canceled by user|superseded by new build)$/i

const sentence = (text: string) => `${text[0].toUpperCase()}${text.slice(1)}`

/** Nothing for a build that waits, runs, succeeded or failed. */
export function calledOff(
  build: Build,
  events: ReadonlyArray<BuildEvent>,
  named: (email: string) => string,
): string | undefined {
  if (build.status === 'expired') return 'Its files were cleaned up'
  if (build.status !== 'canceled') return undefined
  const { approval } = build
  if (approval?.state === 'rejected') {
    const by = approval.decided_by && named(approval.decided_by)
    return [by, approval.reason].filter(Boolean).join(': ') || undefined
  }
  if (build.superseded_by) return 'A newer push took its place'
  const event = events.findLast((each) => each.to_status === 'canceled')
  if (event?.reason && !PLAIN.test(event.reason)) return sentence(event.reason)
  // The daemon writes an email here; an id says nothing to anyone.
  const by = event?.actor?.includes('@') ? named(event.actor) : undefined
  const ran = ranFor(build)
  const after = ran === undefined ? undefined : `after ${span(ran)}`
  if (by) return [`By ${by}`, after].filter(Boolean).join(', ')
  return after && sentence(after)
}
