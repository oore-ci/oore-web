// Asking for what the stores measure, and for the stores to be read again.
import { refreshStoreVitals, syncStoreReleases } from '@oore/client/operations'
import { getStoreVitalsOptions } from '@oore/client/solid-query'
import { useMutation, useQuery } from '@tanstack/solid-query'
import type { Beside } from './as-of'
import { optional } from './cache'
import { client } from './client'
import { refresh } from './refresh'

/** The stores are read by the hour; asking more often says nothing new. */
const STALE_MS = 10 * 60_000

export function useVitals(meta?: Beside) {
  return useQuery(() => ({
    ...optional(getStoreVitalsOptions({ client: client() })),
    staleTime: STALE_MS,
    meta,
  }))
}

/** Reads the stores now: their numbers, and the releases that stand there. */
export function useCheckStores() {
  return useMutation(() => {
    const api = client()
    return {
      mutationFn: async (projectId: string | undefined) => {
        await refreshStoreVitals({ client: api })
        return syncStoreReleases({
          client: api,
          body: { project_id: projectId },
        })
      },
      onSuccess: () => refresh('Releases'),
    }
  })
}
