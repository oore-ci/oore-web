// Asking for what the stores measure, and for the stores to be read again.
import {
  getStoreVitals,
  refreshStoreVitals,
  syncStoreReleases,
} from '@oore/client/operations'
import { getStoreVitalsOptions } from '@oore/client/solid-query'
import type { StoreVitalsResponse } from '@oore/client/models'
import { useMutation, useQuery } from '@tanstack/solid-query'
import type { Beside } from './as-of'
import { optional } from './cache'
import { client } from './client'
import { isRefused } from './either'
import { readCounted, readSaid, vitalsOf } from './health'
import { refresh } from './refresh'
import { nowSeconds } from './time'

/** The stores are read by the hour; asking more often says nothing new. */
const STALE_MS = 10 * 60_000

export function useVitals(meta?: Beside) {
  return useQuery(() => ({
    ...optional(getStoreVitalsOptions({ client: client() })),
    staleTime: STALE_MS,
    meta,
  }))
}

/**
 * Reads the stores now: their numbers, and the releases that stand there.
 * Answers with what was read, in words.
 */
export function useCheckStores() {
  return useMutation(() => {
    const api = client()
    return {
      mutationFn: async (projectId: string | undefined) => {
        const own = (answered: StoreVitalsResponse) =>
          projectId ? vitalsOf(answered.apps, projectId) : answered.apps
        const before = own(await getStoreVitals({ client: api }))
        const [read, synced] = await Promise.all([
          refreshStoreVitals({
            client: api,
            body: { project_id: projectId },
          }),
          // A viewer may have the numbers read again, but not the releases.
          syncStoreReleases({
            client: api,
            body: { project_id: projectId },
          }).catch((cause: unknown) => {
            if (isRefused(cause) && before.length > 0) return undefined
            throw cause
          }),
        ])
        const after = own(read)
        if (after.length > 0) {
          // An older daemon reads every app and does not say how far it came.
          if (read.refresh)
            return readCounted(read.refresh, after, synced?.errors ?? [])
          return readSaid(before, after, synced?.errors ?? [], nowSeconds())
        }
        return (
          synced?.errors[0] ??
          (synced?.apps ? 'Releases are up to date' : 'No store is connected')
        )
      },
      onSuccess: () => refresh('Releases'),
    }
  })
}
