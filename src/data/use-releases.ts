// Every app's releases, asked for in two questions: what is on its way, all
// of it, and what is live, the newest of each track. One question for both
// would let new versions push a release that stopped long ago off the end.
import type { OoreClient } from '@oore/client/client'
import type { ReleaseState } from '@oore/client/models'
import { listReleases } from '@oore/client/operations'
import { listReleasesOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { scoped, spared } from './cache'
import { client } from './client'
import { inLanes } from './lanes'
import { liveReleases } from './releases'

/** The most the daemon gives at once. */
const PAGE = 200
/** How far back the live ones are looked for. */
const LOOKS_BACK = 1000

const MOVING: Array<ReleaseState> = [
  'uploading',
  'processing',
  'blocked',
  'in_review',
  'approved',
  'rejected',
  'rolling',
  'paused',
  'halted',
]

async function readReleases(
  api: OoreClient,
  state: string,
  most: number,
  signal: AbortSignal,
) {
  const page = (offset: number) =>
    listReleases({
      client: api,
      query: { state, limit: PAGE, offset },
      signal,
    })
  const first = await page(0)
  const pages = Math.ceil(Math.min(first.total, most) / PAGE)
  const rest = Array.from(
    { length: Math.max(0, pages - 1) },
    (_, at) => (at + 1) * PAGE,
  )
  const releases = [first, ...(await inLanes(rest, page))].flatMap(
    (each) => each.releases,
  )
  return {
    // One that came in between two pages may be in both.
    releases: [...new Map(releases.map((each) => [each.id, each])).values()],
    /** Older ones that were not looked at. */
    unread: Math.max(0, first.total - most),
  }
}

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
    const state = MOVING.join(',')
    const { api, enabled, queryKey } = question(state)
    return spared({
      enabled,
      queryKey,
      queryFn: ({ signal }) => readReleases(api, state, Infinity, signal),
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
