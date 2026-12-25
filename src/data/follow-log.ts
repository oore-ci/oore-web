// Follows the log of a build that is still going, over whatever the network
// does: a stream that ends or goes silent is opened again from the last line
// that is here, and until it is back the log is asked for every few seconds.
import { isOoreApiError, type OoreClient } from '@oore/client/client'
import { streamBuildLogEvents } from '@oore/client/logs'
import type { BuildLogChunk } from '@oore/client/models'
import { getBuildLogs } from '@oore/client/operations'
import { isRefused } from './either'
import { PAGE, readMarkers } from './log-glance'
import { jittered, reconnectDelay } from './live-events'
import { createLogFrameBatcher, mergeBuildLogChunks } from './log-merge'
import { BEGIN_MS, SILENT_MS, unlessSilent } from './silence'
import { isMarker } from './steps'

const POLL_MS = 2500
/** Lines read again on each poll, in case some were stored out of order. */
const POLL_BACKFILL = 50
/** How long a hidden tab keeps its stream, for a quick look elsewhere. */
const HIDDEN_MS = 5000
/** A stream that lasted this long was a good one. */
const STEADY_MS = 10_000

const UNAUTHORIZED = 401
/** The session is over, or this person may not see the build any more. */
const CLOSED = new Set([UNAUTHORIZED, 403, 404])
/** The daemon asks for patience, which is not a no. */
const LATER = new Set([408, 429])

export interface Following {
  /**
   * Nobody reads the log: only the markers of its steps are wanted, and what
   * else was written so far is not asked for.
   */
  glance: boolean
  /** What was written so far has been asked for, or could not be. */
  onRead: () => void
  onLines: (lines: Array<BuildLogChunk>) => void
  /** The build said it is done; its last lines have been asked for. */
  onDone: () => void
  /** The daemon does not know this session any more. */
  onSignedOut: () => void
}

/**
 * Follows a running build's log until the returned stop runs or the build
 * ends. A stream holds one of the few connections all tabs share, so a hidden
 * tab lets go of it, and reads what it missed when it is shown again.
 */
export function followLog(
  api: OoreClient,
  buildId: string,
  to: Following,
): () => void {
  const abort = new AbortController()
  const bySequence = new Map<number, BuildLogChunk>()
  let ordered: Array<BuildLogChunk> = []
  let last = -1
  let { glance } = to
  let timer: ReturnType<typeof setInterval> | undefined
  let asking: Promise<boolean> | undefined
  let ended = false
  let stream: AbortController | undefined
  let hiding: ReturnType<typeof setTimeout> | undefined

  const add = (chunks: Array<BuildLogChunk>) => {
    if (abort.signal.aborted || chunks.length === 0) return
    const first = last === -1
    const merged = mergeBuildLogChunks(
      ordered,
      bySequence,
      glance ? chunks.filter((line) => isMarker(line.content)) : chunks,
    )
    last = Math.max(last, chunks.at(-1)?.sequence ?? -1, merged.lastSequence)
    if (!merged.changed && !first) return
    ordered = merged.logs
    to.onLines(ordered)
  }
  /** The markers and the last line. False when the daemon cannot say. */
  const readGlance = async (): Promise<boolean> => {
    const asking = {
      signal: abort.signal,
      fetch: unlessSilent(api, { beginMs: last >= 0 ? BEGIN_MS : SILENT_MS }),
    }
    const { logs } = await getBuildLogs({
      client: api,
      path: { build_id: buildId },
      query: { tail: 1 },
      ...asking,
    })
    if (logs.length > 1) return false
    // Asked after the last line, so no marker before it is missed.
    const markers =
      logs.length > 0 ? await readMarkers(api, buildId, asking) : []
    if (!markers) return false
    add([...markers, ...logs].toSorted((a, b) => a.sequence - b.sequence))
    return true
  }
  // Pages until caught up, so a verbose log never falls behind.
  const read = async () => {
    if (glance) {
      if (await readGlance()) return
      glance = false
      last = -1
    }
    const known = last
    let after = Math.max(-1, known - POLL_BACKFILL)
    for (;;) {
      const { logs } = await getBuildLogs({
        client: api,
        path: { build_id: buildId },
        query: { after_sequence: after >= 0 ? after : undefined, limit: PAGE },
        signal: abort.signal,
        fetch: unlessSilent(api, {
          beginMs: known >= 0 ? BEGIN_MS : SILENT_MS,
        }),
      })
      // The daemon drops the middle of a very long log. Once the last line
      // here is gone there, what follows it is only known by reading it all.
      if (
        known >= 0 &&
        after >= 0 &&
        after < known &&
        logs[0]?.sequence > known
      ) {
        after = -1
        continue
      }
      add(logs)
      if (logs.length < PAGE) return
      after = logs.at(-1)?.sequence ?? after
    }
  }
  /** Whether the daemon answered. One read at a time serves all who ask. */
  const ask = (): Promise<boolean> => {
    asking ??= read()
      .then(
        () => {
          if (!abort.signal.aborted) to.onRead()
          return true
        },
        (cause: unknown) => {
          if (abort.signal.aborted) return false
          to.onRead()
          // Any other failure is asked about again by the next poll.
          if (isOoreApiError(cause) && CLOSED.has(cause.status)) {
            stop()
            if (cause.status === UNAUTHORIZED) to.onSignedOut()
          }
          return false
        },
      )
      .finally(() => {
        asking = undefined
      })
    return asking
  }
  const stopPolling = () => {
    clearInterval(timer)
    timer = undefined
  }
  const poll = () => {
    timer ??= setInterval(() => void ask(), POLL_MS)
  }
  const batch = createLogFrameBatcher(add)

  /** Hears the stream out. Says whether another one may be opened. */
  const listen = async (signal: AbortSignal): Promise<boolean> => {
    try {
      for await (const event of streamBuildLogEvents({
        client: api,
        path: { build_id: buildId },
        headers: last >= 0 ? { 'Last-Event-ID': `${last}` } : undefined,
        signal,
        // Oore's own web server passes an answer on with its first bytes: for
        // a build that says nothing those are the daemon's sign of life.
        fetch: unlessSilent(api, { onSound: stopPolling }),
        // How to come back is decided here.
        sseMaxRetryAttempts: 1,
      })) {
        if (signal.aborted) return false
        if (event.type === 'log') batch.enqueue(event.chunk)
        if (event.type === 'done') {
          // The daemon lets nobody listen for more than five minutes at once.
          if (event.reason === 'authorization_ended') return true
          ended = true
          stopPolling()
          batch.flush()
          await ask()
          if (!abort.signal.aborted) to.onDone()
          return false
        }
      }
      return true
    } catch (cause) {
      // No stream: asking on a timer is the supported way without one.
      return (
        !isRefused(cause) || (isOoreApiError(cause) && LATER.has(cause.status))
      )
    } finally {
      batch.flush()
    }
  }

  const start = async () => {
    const mine = new AbortController()
    stream = mine
    let attempt = 0
    while (!mine.signal.aborted) {
      // Until the stream is heard: giving up on one takes a while.
      poll()
      // What is here already is not streamed again.
      if (await ask()) {
        if (mine.signal.aborted) return
        const since = Date.now()
        if (!(await listen(mine.signal))) break
        if (Date.now() - since > STEADY_MS) attempt = 0
      }
      if (mine.signal.aborted) return
      poll()
      attempt += 1
      await pauseFor(jittered(reconnectDelay(attempt)), mine.signal)
    }
    if (!mine.signal.aborted && !ended) poll()
  }
  const pause = () => {
    stream?.abort()
    stream = undefined
    stopPolling()
  }
  const turned = () => {
    clearTimeout(hiding)
    if (ended) return
    if (document.hidden) hiding = setTimeout(pause, HIDDEN_MS)
    else if (!stream) void start()
  }
  const stop = () => {
    document.removeEventListener('visibilitychange', turned)
    clearTimeout(hiding)
    abort.abort()
    pause()
    batch.cancel()
  }
  document.addEventListener('visibilitychange', turned)
  void start()
  turned()
  return stop
}

/** Waits, or stops waiting when `signal` says so. */
function pauseFor(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms)
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer)
        resolve()
      },
      { once: true },
    )
  })
}
