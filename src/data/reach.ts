// Whether the daemon can be reached. Any request that got no answer raises a
// doubt; the daemon is then asked itself, and while it is away it is asked
// again until it is back. Then everything on screen is asked for once more,
// so nobody has to reload.
import { getMe } from '@oore/client/operations'
import { createSignal, untrack } from 'solid-js'
import { cache } from './cache'
import { client } from './client'
import { isUnreachable, waitBefore } from './reach-rules'
import { session } from './session'

const PATIENCE_MS = 8000

const [away, setAway] = createSignal(false)
const [asking, setAsking] = createSignal(false)
export { asking, away }

let timer: ReturnType<typeof setTimeout> | undefined
let attempt = 0
/** Which Oore the question is for; an answer about another one is dropped. */
let round = 0
/** The round that is being asked for, while it is. */
let busy: number | undefined
let onBack: (() => void) | undefined

async function answers(): Promise<boolean> {
  try {
    await getMe({
      client: client(),
      signal: AbortSignal.timeout(PATIENCE_MS),
    })
    return true
  } catch (cause) {
    return !isUnreachable(cause)
  }
}

/** Asks for everything on screen once more. */
export function askAgain(): void {
  // What failed starts over, and what was kept is asked for again.
  void cache.resetQueries({
    predicate: ({ state }) =>
      state.status === 'error' && state.data === undefined,
  })
  void cache.invalidateQueries()
}

function comeBack(): void {
  setAway(false)
  askAgain()
  onBack?.()
}

/** Asks the daemon whether it is there, and keeps asking while it is not. */
export async function doubt(): Promise<void> {
  if (busy === round || !untrack(session).token) return
  clearTimeout(timer)
  const asked = round
  busy = asked
  setAsking(true)
  const there = await untrack(answers)
  if (asked !== round) return
  busy = undefined
  setAsking(false)
  if (!there) {
    setAway(true)
    timer = setTimeout(() => void doubt(), waitBefore(attempt, document.hidden))
    attempt += 1
    return
  }
  attempt = 0
  if (untrack(away)) comeBack()
}

/** Another Oore, or nobody signed in: what was known is about the old one. */
export function forgetReach(): void {
  round += 1
  attempt = 0
  clearTimeout(timer)
  setAsking(false)
  setAway(false)
}

/** Watches every answer for one that did not come. Returns how to stop. */
export function watchReach(back: () => void): () => void {
  onBack = back
  const look = (state: { status: string; error: unknown }) => {
    if (state.status === 'error' && isUnreachable(state.error)) void doubt()
  }
  // A person who returns to the tab, or to a network, does not wait.
  const now = () => {
    if (untrack(away) && !document.hidden) void doubt()
  }
  const quit = new AbortController()
  const { signal } = quit
  document.addEventListener('visibilitychange', now, { signal })
  addEventListener('online', now, { signal })
  addEventListener('offline', () => void doubt(), { signal })
  const stops = [
    cache.getQueryCache().subscribe((event) => {
      if (event.type === 'updated' && event.action.type === 'error') {
        look(event.query.state)
      }
    }),
    cache.getMutationCache().subscribe((event) => {
      if (event.type === 'updated' && event.action.type === 'error') {
        look(event.mutation.state)
      }
    }),
    () => quit.abort(),
    forgetReach,
  ]
  // One may have failed before anybody watched.
  for (const query of cache.getQueryCache().getAll()) look(query.state)
  return () => {
    for (const stop of stops) stop()
  }
}
