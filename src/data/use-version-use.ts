// Asking who has each version of an app.
import { getProjectVersionUseOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { optional } from './cache'
import { client } from './client'

/** The daemon reads Crashlytics twice an hour. */
const STALE_MS = 5 * 60_000

export function useVersionUse(projectId: () => string) {
  return useQuery(() => ({
    ...optional(
      getProjectVersionUseOptions({
        client: client(),
        path: { project_id: projectId() },
      }),
    ),
    staleTime: STALE_MS,
  }))
}
