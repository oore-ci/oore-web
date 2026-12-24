// Every account of this Oore, in one answer that every screen shares. The
// daemon gives 100 at a time.
import { listUsers } from '@oore/client/operations'
import { listUsersOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { scoped, when } from './cache'
import { client } from './client'
import { everyPage } from './every-page'

const PAGE = 100

/**
 * Every account, as `{ users, total }`. Only owners and admins may ask. Like
 * `useEveryApp`, it is one key: never wrap it in `spared`.
 */
export function useEveryUser(wanted: () => boolean = () => true) {
  return useQuery(() => {
    const api = client()
    const { enabled, queryKey } = scoped(
      listUsersOptions({ client: api, query: { limit: PAGE } }),
    )
    return when(
      {
        enabled,
        queryKey: [...queryKey, 'every'],
        queryFn: async ({ signal }: { signal: AbortSignal }) => {
          const { items, total } = await everyPage(async (offset) => {
            const page = await listUsers({
              client: api,
              query: { limit: PAGE, offset },
              signal,
            })
            return { items: page.users, total: page.total }
          })
          return { users: items, total }
        },
      },
      wanted(),
    )
  })
}
