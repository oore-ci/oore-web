// Keeps cached answers fresh from `GET /v1/events`. A build, release or
// runner event marks the queries with its tags stale; the ones on screen
// refetch. While the stream is down, queries poll at their own pace.
import { isOoreApiError } from '@oore/client/client'
import { streamLiveEvents } from '@oore/client/events'
import type { BuildChangedEvent } from '@oore/client/models'
import { createSignal, untrack } from 'solid-js'
import { cache } from './cache'
import { client } from './client'
import {
  ALL_LIVE_TAGS,
  createTagBatcher,
  jittered,
  LIVE_FALLBACK_POLL_MS,
  queryHasTag,
  reconnectDelay,
  STORE_TAGS,
  tagsForLiveEvent,
} from './live-events'
import { shareLive } from './live-tabs'
import { look } from './look'
import { doubt } from './reach'
import { endSession, session } from './session'
import { BEGIN_MS, SILENT_MS, unlessSilent } from './silence'

const RESTART_MS = 1500
const READS_MS = 1000
const UNAUTHORIZED = 401

const [connected, setConnected] = createSignal(false)

/**
 * How long a `refetchInterval` waits: `ms`, or the slow fallback while the
 * stream is up. The cache calls it before each wait, outside any tracking, and
 * wants the answer as it is then.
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

/**
 * Follows the stream for the current session until the returned stop runs.
 *
 * Over plain HTTP a browser opens six connections to a daemon, for all its
 * tabs together, and a stream holds one for good: the sixth tab would never
 * load. So a hidden tab lets go of its stream once another tab has one, and
 * hears from that tab what happened.
 */
export function followLiveEvents(): () => void {
  const { token, instance, userId } = session()
  if (!token) return () => {}
  const sessionToken = token

  const stream = client()
  const refetch = (tags: Set<string>) => {
    void cache.invalidateQueries({
      predicate: (query) => queryHasTag(query, tags),
    })
  }
  const batcher = createTagBatcher(refetch)
  /** With hundreds of apps some store is always being read. */
  const reads = createTagBatcher(refetch, READS_MS)
  const stale = (tags: ReadonlyArray<string>) => {
    batcher.add(tags.filter((tag) => !STORE_TAGS.includes(tag)))
    reads.add(tags.filter((tag) => STORE_TAGS.includes(tag)))
  }
  let abort: AbortController | undefined
  let retryTimer: ReturnType<typeof setTimeout> | undefined
  let attempt = 0
  let hasConnected = false
  let rejected = false

  async function connect(quit: AbortController) {
    attempt += 1
    try {
      for await (const event of streamLiveEvents({
        client: stream,
        signal: quit.signal,
        onSseError: (cause) => {
          rejected ||= isOoreApiError(cause) && cause.status === UNAUTHORIZED
        },
        fetch: unlessSilent(stream, {
          beginMs: hasConnected ? BEGIN_MS : SILENT_MS,
        }),
      })) {
        if (quit.signal.aborted) return
        if (event.type === 'ready') {
          attempt = 0
          setConnected(true)
          tabs.lead()
          // Older daemons do not replay, so catch up after a reconnect.
          if (hasConnected) changed(ALL_LIVE_TAGS)
          hasConnected = true
        } else if (event.type === 'resync') {
          changed(ALL_LIVE_TAGS)
        } else if (event.type === 'done') {
          break
        } else {
          changed(tagsForLiveEvent(event))
          if (event.type === 'build') say(event.build)
        }
      }
    } catch {
      // Polling covers the gap until the next attempt.
    }

    if (quit.signal.aborted) return
    setConnected(false)
    if (rejected) {
      // Reconnecting with a rejected session would loop forever.
      endSession(sessionToken)
      return
    }
    // It may be a restart, which is over in a moment.
    setTimeout(() => void doubt(), RESTART_MS)
    retryTimer = setTimeout(
      () => void connect(quit),
      jittered(reconnectDelay(attempt)),
    )
  }

  const changed = (tags: Array<string>) => {
    stale(tags)
    tabs.tell(tags)
  }
  const rest = () => {
    abort?.abort()
    abort = undefined
    clearTimeout(retryTimer)
    setConnected(false)
  }
  const start = () => {
    if (abort) return
    attempt = 0
    abort = new AbortController()
    void connect(abort)
  }
  const tabs = shareLive(`oore-live ${instance.baseUrl} ${userId ?? ''}`, {
    start,
    rest,
    heard: stale,
  })
  start()

  return () => {
    tabs.leave()
    rest()
    batcher.cancel()
    reads.cancel()
  }
}
