// Asking for what the stores measure, and for the stores to be read again.
import { refreshStoreVitals } from '@oore/client/operations'
import { getStoreVitalsOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import type { Beside } from './as-of'
import { optional } from './cache'
import { client } from './client'
import { pollNow } from './live'
import { STORE_TAGS } from './live-events'
import { mutateAction } from './refresh'
import { isReading } from './store-status'

/** The stores are read by the hour; asking more often says nothing new. */
const STALE_MS = 10 * 60_000
/** A read is over within seconds. */
export const READING_MS = 3000

export function useVitals(meta?: Beside) {
  return useQuery(() => ({
    ...optional(getStoreVitalsOptions({ client: client() })),
    staleTime: STALE_MS,
    refetchInterval: ({ state }) =>
      state.data?.apps.some(isReading) ? pollNow(READING_MS) : false,
    meta,
  }))
}

/**
 * Has the stores read now: numbers, crashes and releases, of one app or of
 * all. It answers at once; each app's status says when its read is over.
 */
export const useCheckStores = () =>
  mutateAction(
    (projectId: string | undefined) =>
      refreshStoreVitals({
        client: client(),
        body: { project_id: projectId, wait: false },
      }),
    ...STORE_TAGS,
  )
