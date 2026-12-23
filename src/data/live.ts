// Keeps cached answers fresh from `GET /v1/events`. A build, release or
// runner event marks the queries with its tags stale; the ones on screen
// refetch. While the stream is down, queries poll at their own pace.
import { streamLiveEvents } from '@oore/client/events'
import type { BuildChangedEvent } from '@oore/client/models'
import { createSignal, untrack } from 'solid-js'
import { cache } from './cache'
import { client } from './client'
import {
  ALL_LIVE_TAGS,
  createTagBatcher,
  LIVE_FALLBACK_POLL_MS,
  queryHasTag,
  reconnectDelay,
  tagsForLiveEvent,
} from './live-events'
import { look } from './look'
import { doubt } from './reach'
import { endSession, session } from './session'

const RESTART_MS = 1500

const [connected, setConnected] = createSignal(false)

/**
 * The same, for a `refetchInterval` function: the cache calls it before each
 * wait, outside any tracking, and wants the answer as it is then.
 */
export function pollNow(ms: number): number {
  return untrack(connected) ? LIVE_FALLBACK_POLL_MS : ms
}

const ENDED = new Set(['succeeded', 'failed', 'timed_out', 'canceled'])

/** A build that ended while nobody looked, for a person who asked for it. */
function say(event: BuildChangedEvent): void {
  if (!ENDED.has(event.status) || !untrack(look).tells) return
  if (!document.hidden || Notification.permission !== 'granted') return
  void import('./tell').then((tell) => tell.tellOf(event))
}

// The generated SSE client reports HTTP failures as plain errors.
function isUnauthorizedStreamError(cause: unknown): boolean {
  return cause instanceof Error && /^SSE failed: 401\b/.test(cause.message)
}

/** Follows the stream for the current session until the returned stop runs. */
export function followLiveEvents(): () => void {
  const token = session().token
  if (!token) return () => {}
  const sessionToken = token

  const stream = client()
  const abort = new AbortController()
  const batcher = createTagBatcher((tags) => {
    void cache.invalidateQueries({
      predicate: (query) => queryHasTag(query, tags),
    })
  })
  let retryTimer: ReturnType<typeof setTimeout> | undefined
  let attempt = 0
  let hasConnected = false
  let rejected = false

  async function connect() {
    attempt += 1
    try {
      for await (const event of streamLiveEvents({
        client: stream,
        signal: abort.signal,
        onSseError: (cause) => {
          rejected ||= isUnauthorizedStreamError(cause)
        },
      })) {
        if (abort.signal.aborted) return
        if (event.type === 'ready') {
          attempt = 0
          setConnected(true)
          // Older daemons do not replay, so catch up after a reconnect.
          if (hasConnected) batcher.add(ALL_LIVE_TAGS)
          hasConnected = true
        } else if (event.type === 'resync') {
          batcher.add(ALL_LIVE_TAGS)
        } else if (event.type === 'done') {
          break
        } else {
          batcher.add(tagsForLiveEvent(event))
          if (event.type === 'build') say(event.build)
        }
      }
    } catch {
      // Polling covers the gap until the next attempt.
    }

    if (abort.signal.aborted) return
    setConnected(false)
    if (rejected) {
      // Reconnecting with a rejected session would loop forever.
      endSession(sessionToken)
      return
    }
    // It may be a restart, which is over in a moment.
    setTimeout(() => void doubt(), RESTART_MS)
    retryTimer = setTimeout(() => void connect(), reconnectDelay(attempt))
  }

  void connect()

  return () => {
    abort.abort()
    batcher.cancel()
    if (retryTimer) clearTimeout(retryTimer)
    setConnected(false)
  }
}
