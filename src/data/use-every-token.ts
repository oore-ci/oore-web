// Every API token, the revoked and expired ones too. The daemon gives 100 at a
// time, newest first, and an old one can still work.
import { listApiTokens } from '@oore/client/operations'
import { listApiTokensOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { scoped } from './cache'
import { client } from './client'
import { everyPage } from './every-page'

const PAGE = 100

/** Every token, as `{ tokens, total }`. */
export function useEveryToken() {
  return useQuery(() => {
    const api = client()
    const { enabled, queryKey } = scoped(
      listApiTokensOptions({ client: api, query: { limit: PAGE } }),
    )
    return {
      enabled,
      queryKey: [...queryKey, 'every'],
      queryFn: async ({ signal }: { signal: AbortSignal }) => {
        const { items, total } = await everyPage(async (offset) => {
          const page = await listApiTokens({
            client: api,
            query: { limit: PAGE, offset },
            signal,
          })
          return { items: page.tokens, total: page.total }
        })
        return { tokens: items, total }
      },
    }
  })
}
