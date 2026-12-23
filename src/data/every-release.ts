// Reads releases a page at a time: the daemon gives 200, the newest first.
import type { OoreClient } from '@oore/client/client'
import type { ReleaseState } from '@oore/client/models'
import { listReleases } from '@oore/client/operations'
import { everyPage } from './every-page'

/** The most the daemon gives at once. */
export const PAGE = 200

const STATES: Array<ReleaseState> = [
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
/** What is on its way, or stopped there. */
export const MOVING = STATES.join(',')

export async function readReleases(
  api: OoreClient,
  state: string,
  most: number,
  signal?: AbortSignal,
) {
  const { items, total } = await everyPage(async (offset) => {
    const page = await listReleases({
      client: api,
      query: { state, limit: PAGE, offset },
      signal,
    })
    return { items: page.releases, total: page.total }
  }, most)
  /** Older ones that were not looked at. */
  return { releases: items, unread: Math.max(0, total - most) }
}

/**
 * The newest releases, and every older one that is still on its way: new
 * versions never push one that stopped long ago off the end.
 */
export async function readRecentReleases(
  api: OoreClient,
  signal?: AbortSignal,
) {
  const newest = await listReleases({
    client: api,
    query: { limit: PAGE },
    signal,
  })
  if (newest.total <= newest.releases.length) return newest
  const { releases } = await readReleases(api, MOVING, Infinity, signal)
  const listed = new Set(newest.releases.map((each) => each.id))
  return {
    ...newest,
    releases: [
      ...newest.releases,
      ...releases.filter((each) => !listed.has(each.id)),
    ],
  }
}
