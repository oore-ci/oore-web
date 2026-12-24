// What this daemon can do beyond the oldest one this app still works with.
// It names its newer abilities itself; a name that is missing means the
// question is asked the old way.
import { getInstanceMetaOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import type { Beside } from './as-of'
import { cache, optional } from './cache'
import { client } from './client'

/** All of these came with one release of the daemon. */
export type Feature = 'signing_expiry' | 'user_projects'

/** A daemon learns something new only when it is updated. */
const STALE_MS = 60 * 60_000

const asked = () => optional(getInstanceMetaOptions({ client: client() }))

export function useMeta(meta?: Beside) {
  return useQuery(() => ({ ...asked(), staleTime: STALE_MS, meta }))
}

/** Whether the daemon names it, or `undefined` when it did not say. */
export async function hasFeature(
  feature: Feature,
): Promise<boolean | undefined> {
  return (await cache.ensureQueryData(asked()))?.features.includes(feature)
}
