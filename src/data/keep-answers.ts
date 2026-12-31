// Writes down what the lists last said when the page goes away, for the next
// load to draw at once. `kept.ts` reads it back.
import type { QueryClient } from '@tanstack/solid-query'
import * as v from 'valibot'
import { askedSchema } from './kept'
import { keptKey, localToken, session, signInOf } from './session'

const KEPT = new Set([
  'buildsOfTheDay',
  'expiringEverywhere',
  'getBuildInsights',
  'getInbox',
  'getMe',
  'listApprovalRequests',
  'listBuilds',
  'listOperatorIncidents',
  'listProjectLogos',
  'listProjects',
  'listRecentFeedback',
  'listReleases',
  'listRunners',
])
/** Browsers give a site about five million characters for a tab. */
const MOST_CHARACTERS = 1_500_000

function keep(cache: QueryClient): void {
  const { instance, token } = session()
  const by = signInOf(instance.id)
  // Signing out ends the page too, after the sign-in was forgotten.
  if (!token || !by) return
  // Someone else has signed in since: these answers are not theirs to see.
  if (localToken(instance.id) !== token) return
  const answers = cache
    .getQueryCache()
    .getAll()
    .flatMap(({ queryKey, state }) => {
      const [of, asked] = queryKey
      const { success, output } = v.safeParse(askedSchema, asked)
      return of === instance.id &&
        success &&
        KEPT.has(output._id) &&
        state.status === 'success' &&
        state.data !== null
        ? [{ key: queryKey, data: state.data, at: state.dataUpdatedAt }]
        : []
    })
  try {
    const text = JSON.stringify({
      by,
      at: Date.now(),
      answers,
    })
    if (text.length > MOST_CHARACTERS)
      sessionStorage.removeItem(keptKey(instance.id))
    else sessionStorage.setItem(keptKey(instance.id), text)
  } catch {
    // Storage is full or blocked: the next load starts empty, as before.
  }
}

export function keepOnLeave(cache: QueryClient): void {
  addEventListener('pagehide', () => keep(cache))
}
