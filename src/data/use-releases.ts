// Every app's releases, asked for in two questions: what is on its way, all
// of it, and what is live, the newest of each track. One question for both
// would let new versions push a release that stopped long ago off the end.
import { listReleasesOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { scoped, spared } from './cache'
import { client } from './client'
import { MOVING, PAGE, readReleases } from './every-release'
import { liveReleases } from './releases'

/** How far back the live ones are looked for. */
const LOOKS_BACK = 1000

function question(state: string) {
  const api = client()
  const { enabled, queryKey } = scoped(
    listReleasesOptions({ client: api, query: { state, limit: PAGE } }),
  )
  return { api, enabled, queryKey: [...queryKey, 'every'] }
}

/** Either may fail and leave the other standing: see `data/answer.ts`. */
export function useMovingReleases() {
  return useQuery(() => {
    const { api, enabled, queryKey } = question(MOVING)
    return spared({
      enabled,
      queryKey,
      queryFn: ({ signal }) => readReleases(api, MOVING, Infinity, signal),
    })
  })
}

export function useLiveReleases() {
  return useQuery(() => {
    const { api, enabled, queryKey } = question('complete')
    return spared({
      enabled,
      queryKey,
      queryFn: async ({ signal }) => {
        const { releases, unread } = await readReleases(
          api,
          'complete',
          LOOKS_BACK,
          signal,
        )
        // Only what is live is kept: most of the list is history.
        return { releases: liveReleases(releases), unread }
      },
    })
  })
}
