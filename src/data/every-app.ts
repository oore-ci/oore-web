// Reads every app a person can see. The daemon gives 200 at a time, so the
// other pages follow the first.
import type { OoreClient } from '@oore/client/client'
import { listProjects } from '@oore/client/operations'
import { everyPage } from './every-page'

/** The most the daemon gives at once. */
export const PAGE = 200

/** The followed apps first, then the ones built last. */
export async function readEveryApp(api: OoreClient, signal?: AbortSignal) {
  const { items, total } = await everyPage(async (offset) => {
    const page = await listProjects({
      client: api,
      query: { sort: 'activity', limit: PAGE, offset },
      signal,
    })
    return { items: page.projects, total: page.total }
  })
  return { projects: items, total }
}
