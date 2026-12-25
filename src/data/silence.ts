// Gives up on an answer that went silent. A network that drops a connection
// without a word (a VPN, a NAT, a proxy) leaves both ends waiting for good.
import type { OoreClient } from '@oore/client/client'

/** The daemon writes to an open stream every 15 seconds, news or not. */
export const SILENT_MS = 40_000
/**
 * How long an answer may take to begin where one has come before: what holds
 * it up then is most likely a connection that died.
 */
export const BEGIN_MS = 10_000

interface Listening {
  /** How long the answer may take to begin. */
  beginMs?: number
  /** Something was heard, if only that the daemon is there. */
  onSound?: () => void
}

/**
 * The way `api` asks, for a request that must not wait for good: it fails
 * when no answer begins in time, or when one that began goes silent.
 */
export function unlessSilent(
  api: OoreClient,
  { beginMs = SILENT_MS, onSound }: Listening = {},
): typeof fetch {
  const send = api.getConfig().fetch ?? fetch
  return async (input, init) => {
    const asked = new Request(input, init)
    const quit = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    const wait = (ms: number) => {
      clearTimeout(timer)
      timer = setTimeout(
        () => quit.abort(new Error('The connection went silent')),
        ms,
      )
    }
    const leave = () => {
      clearTimeout(timer)
      quit.abort(asked.signal.reason)
    }
    const over = () => {
      clearTimeout(timer)
      asked.signal.removeEventListener('abort', leave)
    }
    if (asked.signal.aborted) leave()
    else asked.signal.addEventListener('abort', leave, { once: true })
    wait(beginMs)
    try {
      const answer = await send(new Request(asked, { signal: quit.signal }))
      if (!answer.body) {
        over()
        return answer
      }
      wait(SILENT_MS)
      const heard = new TransformStream<
        Uint8Array<ArrayBuffer>,
        Uint8Array<ArrayBuffer>
      >({
        transform(chunk, to) {
          wait(SILENT_MS)
          onSound?.()
          to.enqueue(chunk)
        },
        flush: over,
      })
      return new Response(answer.body.pipeThrough(heard), answer)
    } catch (cause) {
      over()
      throw cause
    }
  }
}
