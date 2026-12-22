// Lists survive a reload: when the page goes away their last answers are
// kept for this tab, and the next load draws them at once while the daemon
// is asked again. Only lists named here are kept, never a log, a secret or
// a key, and signing out or in drops them.
import type { QueryClient } from '@tanstack/solid-query'
import * as v from 'valibot'
import { keptKey, session, signInOf } from './session'

const KEPT = new Set([
  'buildsOfTheDay',
  'getBuildInsights',
  'getInbox',
  'getMe',
  'listApprovalRequests',
  'listBuilds',
  'listOperatorIncidents',
  'listProjects',
  'listRecentFeedback',
  'listReleases',
  'listRunners',
  'signingEverywhere',
])
/** Takes a request per app, and moves by the day: its own pace will do. */
const SLOW = new Set(['signingEverywhere'])
/** An older answer says too little about now to be worth drawing. */
const OLDEST_MS = 10 * 60_000
/** Browsers give a site about five million characters for a tab. */
const MOST_CHARACTERS = 1_500_000

const answerSchema = v.object({
  key: v.array(v.unknown()),
  data: v.unknown(),
  at: v.number(),
})
const keptSchema = v.pipe(
  v.string(),
  v.parseJson(),
  v.object({
    /** Which sign-in read it: another one starts with nothing. */
    by: v.string(),
    at: v.number(),
    answers: v.array(answerSchema),
  }),
)

function keep(cache: QueryClient): void {
  const { instance, token } = session()
  const by = signInOf(instance.id)
  // Signing out ends the page too, after the sign-in was forgotten.
  if (!token || !by) return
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

const askedSchema = v.object({ _id: v.string() })

/**
 * Puts back what the last page of this tab knew, as old answers: the page
 * draws them at once and asks for each one again.
 */
function putBack(cache: QueryClient): void {
  const { instance, token } = session()
  if (!token) return
  try {
    const found = v.safeParse(
      keptSchema,
      sessionStorage.getItem(keptKey(instance.id)),
    )
    if (!found.success) return
    const { by, at, answers } = found.output
    if (by !== signInOf(instance.id) || Date.now() - at > OLDEST_MS) return
    for (const { key, data, at: updatedAt } of answers) {
      cache.setQueryData(key, data, { updatedAt })
      const asked = v.safeParse(askedSchema, key[1])
      if (asked.success && SLOW.has(asked.output._id)) continue
      void cache.invalidateQueries({ queryKey: key, exact: true })
    }
  } catch {
    // Storage is blocked.
  }
}

export function keepAnswers(cache: QueryClient): void {
  putBack(cache)
  addEventListener('pagehide', () => keep(cache))
}
