// The one query cache. Keys come from `@oore/client/solid-query`, scoped to
// the active Oore by `scoped()`.
import { isOoreApiError } from '@oore/client/client'
import {
  MutationCache,
  QueryCache,
  QueryClient,
  skipToken,
  type QueryFunction,
  type QueryFunctionContext,
  type QueryKey,
  type SkipToken,
} from '@tanstack/solid-query'
import { neverHold } from './never-hold'
import { endSession, session } from './session'

const UNAUTHORIZED = 401

/** The daemon answered and said no, which asking again does not change. */
export function isRefused(cause: unknown): boolean {
  return isOoreApiError(cause) && cause.status >= 400 && cause.status < 500
}

/** Ends the session when the daemon rejects the token a request carried. */
function reportApiError(cause: unknown): void {
  if (!isOoreApiError(cause) || cause.status !== UNAUTHORIZED) return
  const token = cause.request?.headers
    .get('Authorization')
    ?.replace(/^Bearer\s+/i, '')
  if (token) endSession(token)
}

export const cache = new QueryClient({
  queryCache: new QueryCache({ onError: reportApiError }),
  mutationCache: new MutationCache({ onError: reportApiError }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // What the daemon refused, it refuses again.
      retry: (failureCount, error) => failureCount < 1 && !isRefused(error),
    },
  },
})

neverHold(cache.getQueryCache())

interface GeneratedOptions<TData, TKey extends QueryKey> {
  queryFn?: QueryFunction<TData, TKey> | SkipToken
  queryKey: TKey
}

interface ScopedOptions<TData> {
  /** False while signed out: nothing is asked without a session. */
  enabled: boolean
  queryFn?: QueryFunction<TData, QueryKey> | SkipToken
  queryKey: QueryKey
}

/**
 * Prefixes a generated query key with the active Oore's id, so answers from
 * two instances never share a cache entry, and holds the query back while
 * signed out. Keys become
 * `[instanceId, { _id, tags, ... }]`, which is what live events match on.
 */
export function scoped<TData, TKey extends QueryKey>(
  generated: GeneratedOptions<TData, TKey>,
): ScopedOptions<TData> {
  const { queryFn, queryKey } = generated
  const { instance, token } = session()
  const scopedKey: QueryKey = [instance.id, ...queryKey]
  const enabled = !!token
  if (queryFn === undefined || queryFn === skipToken) {
    return { enabled, queryFn, queryKey: scopedKey }
  }
  return {
    enabled,
    queryKey: scopedKey,
    queryFn: (context: QueryFunctionContext<QueryKey>) =>
      queryFn({
        client: context.client,
        direction: context.direction,
        meta: context.meta,
        pageParam: context.pageParam,
        queryKey,
        signal: context.signal,
      }),
  }
}

/**
 * For what the daemon answers before anyone has signed in, such as how
 * this Oore signs people in.
 */
export function unsigned<TData>(
  options: ScopedOptions<TData>,
): ScopedOptions<TData> {
  return { ...options, enabled: true }
}

/** Keeps a scoped query behind another condition while keeping its auth guard. */
export function when<TData>(
  options: ScopedOptions<TData>,
  enabled: boolean,
): ScopedOptions<TData> {
  return { ...options, enabled: options.enabled && enabled }
}

/**
 * For a source a page can do without. A first answer that fails is `null`
 * instead of a rejection: a rejected read takes the whole page down when it
 * lands while the page is still opening. `null` means unknown, never none
 * (`data/answer.ts`). Once there is an answer, a later failure keeps it and
 * marks the query as an error, so an old answer is known to be old. The key
 * differs from the plain query's, so a page that needs the same answer never
 * reads a spared `null`.
 */
export function spared<TData>(
  options: ScopedOptions<TData>,
): ScopedOptions<TData | null> {
  const { queryFn } = options
  const queryKey: QueryKey = [...options.queryKey, 'spared']
  if (queryFn === undefined || queryFn === skipToken) {
    return { enabled: options.enabled, queryFn, queryKey }
  }
  return {
    enabled: options.enabled,
    queryKey,
    queryFn: async (context: QueryFunctionContext<QueryKey>) => {
      try {
        return await queryFn(context)
      } catch (cause) {
        const now = cache.getQueryState(queryKey)
        const known = now?.data !== undefined && now.data !== null
        const first = now?.fetchFailureCount === 0 && !isRefused(cause)
        // Thrown, it is asked once more, or leaves the last answer standing.
        if (known || first || context.signal.aborted) throw cause
        reportApiError(cause)
        return null
      }
    },
  }
}

/** Shorthand for `spared(scoped(generated))` for optional data sources. */
export function optional<TData, TKey extends QueryKey>(
  generated: GeneratedOptions<TData, TKey>,
): ScopedOptions<TData | null> {
  return spared(scoped(generated))
}
