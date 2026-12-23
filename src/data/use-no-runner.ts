// Whether a build waits for a machine that is not there.
import { listRunnersOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { optional, when } from './cache'
import { client } from './client'
import { can } from './permissions'
import { ALL_RUNNERS } from './runners'
import { session } from './session'

/** True only when the daemon said so; a person who may not ask never sees it. */
export function useNoRunner(waits: () => boolean): () => boolean {
  const runners = useQuery(() =>
    when(
      optional(listRunnersOptions({ client: client(), query: ALL_RUNNERS })),
      waits() && can(session().role, 'runners:read'),
    ),
  )
  return () =>
    waits() &&
    runners.isSuccess &&
    runners.data !== null &&
    runners.data.online_total === 0
}
