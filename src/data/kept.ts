// Lists survive a reload: when the page goes away their last answers are
// kept for this tab, and the next load draws them at once while the daemon
// is asked again. Only lists named here are kept, never a log, a secret or
// a key, and signing out or in drops them.
import type { QueryClient } from '@tanstack/solid-query'
import * as v from 'valibot'
import { keptKey, session, signInOf } from './session'

/** Takes a request per app, and moves by the day: its own pace will do. */
const SLOW = new Set(['expiringEverywhere'])
/** An older answer says too little about now to be worth drawing. */
const OLDEST_MS = 10 * 60_000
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

export const askedSchema = v.object({ _id: v.string() })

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
  // Writing them down again is for when the page ends, not for its start.
  void import('./keep-answers').then(({ keepOnLeave }) => {
    keepOnLeave(cache)
  })
}
