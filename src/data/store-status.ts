// What Oore last heard from a store an app is connected to: one short line,
// and the one thing to do about a refusal.
import type { StoreProblem, StoreReadStatus } from '@oore/client/models'
import { webAddress } from './leaving'
import { ago, nowSeconds } from './time'

/** Older daemons give no status, only an error and the time of a read. */
interface Read {
  status?: StoreReadStatus
  error?: string | null
  refreshed_at?: number | null
}

export function statusOf(read: Read): StoreReadStatus {
  return (
    read.status ?? {
      reading: false,
      checked_at: read.refreshed_at ?? undefined,
      problem: read.error ? { code: 'other', message: read.error } : undefined,
    }
  )
}

export const problemOf = (read: Read): StoreProblem | undefined =>
  statusOf(read).problem ?? undefined

export const isReading = (read: Read): boolean => statusOf(read).reading

/** "Reading now", "Read 2m ago" or "Not read yet". */
export function readLine(status: StoreReadStatus, now = nowSeconds()): string {
  if (status.reading) return 'Reading now'
  return status.checked_at
    ? `Read ${ago(now - status.checked_at)}`
    : 'Not read yet'
}

/** The mark in front of a connected store. */
export const rowState = (
  status: StoreReadStatus,
): 'bad' | 'ok' | 'run' | 'wait' => {
  if (status.reading) return 'run'
  if (status.problem) return 'bad'
  return status.checked_at ? 'ok' : 'wait'
}

export interface Fix {
  verb: string
  /** The page at the store. Without one, another account or app ID helps. */
  url?: string
}

const CONSOLES = [
  ['play.google.com', 'Open Play Console'],
  ['appstoreconnect.apple.com', 'Open App Store Connect'],
] as const

/** The one thing to do about it. What passes by itself needs nothing. */
export function fixOf(problem: StoreProblem): Fix | undefined {
  const url = webAddress(problem.fix_url)
  switch (problem.code) {
    case 'no_access':
    case 'api_off': {
      if (!url) return { verb: 'Change' }
      const host = new URL(url).host
      const verb = CONSOLES.find(([each]) => each === host)?.[1]
      return { verb: verb ?? 'Open Google Cloud', url }
    }
    case 'not_connected':
      return { verb: 'Connect' }
    case 'app_not_found':
    case 'app_unknown':
    case 'key_invalid':
      return { verb: 'Change' }
    default:
      return undefined
  }
}

/** Somebody has to act: the store will not take it back by itself. */
export const needsSomeone = (problem: StoreProblem): boolean =>
  fixOf(problem) !== undefined
