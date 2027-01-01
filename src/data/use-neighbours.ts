// The builds around one build in its own pipeline: the ones before, the one
// after, and how long such a build usually takes.
import type { Build } from '@oore/client/models'
import { listBuildsOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo } from 'solid-js'
import { answer } from './answer'
import { optional } from './cache'
import { client } from './client'

const BEFORE = 30

export function useNeighbours(build: () => Build) {
  const pipeline = createMemo(() => build().pipeline_id)
  const created = createMemo(() => build().created_at)
  const before = useQuery(() =>
    optional(
      listBuildsOptions({
        client: client(),
        query: {
          pipeline_id: pipeline(),
          created_before: created(),
          limit: BEFORE,
        },
      }),
    ),
  )
  const after = useQuery(() =>
    optional(
      listBuildsOptions({
        client: client(),
        query: {
          pipeline_id: pipeline(),
          created_after: created() + 1,
          sort: 'created_at',
          direction: 'asc',
          limit: 1,
        },
      }),
    ),
  )
  // The page does not wait for its neighbours; they join when they land.
  const earlier = createMemo(() =>
    before.isSuccess ? (answer(before)?.builds ?? []) : [],
  )
  return {
    earlier,
    /** The same for what is only worth saying once they are known. */
    known: () => answer(before)?.builds ?? [],
    next: () => (after.isSuccess ? answer(after)?.builds[0] : undefined),
  }
}
