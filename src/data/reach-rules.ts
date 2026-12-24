// What counts as no answer from the daemon, and how often to ask again.
import { isOoreApiError } from '@oore/client/client'

/** Answers a proxy gives when the daemon behind it is not there. */
const GATEWAY_ERRORS = new Set([502, 503, 504])
const FIRST_WAIT_MS = 2000
const LONGEST_WAIT_MS = 5000
const UNSEEN_WAIT_MS = 30_000

/** Any other error status still means that the daemon answered. */
export function isUnreachable(cause: unknown): boolean {
  return !isOoreApiError(cause) || GATEWAY_ERRORS.has(cause.status)
}

/** How long to wait before asking again: 2s, 3s, 4.5s, 5s; long while hidden. */
export function waitBefore(attempt: number, hidden: boolean): number {
  if (hidden) return UNSEEN_WAIT_MS
  return Math.min(FIRST_WAIT_MS * 1.5 ** attempt, LONGEST_WAIT_MS)
}
