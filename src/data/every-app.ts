// Reads every app a person can see. The daemon gives 200 at a time, so the
// other pages follow the first.
import type { OoreClient } from '@oore/client/client'
import { listProjects } from '@oore/client/operations'
import { inLanes } from './lanes'

/** The most the daemon gives at once. */
export const PAGE = 200

/** The followed apps first, then the ones built last. */
export async function readEveryApp(api: OoreClient, signal?: AbortSignal) {
  const page = (offset: number) =>
    listProjects({
      client: api,
      query: { sort: 'activity', limit: PAGE, offset },
      signal,
    })
  const first = await page(0)
  const step = first.projects.length
  const rest = step
    ? Array.from(
        { length: Math.ceil(first.total / step) - 1 },
        (_, at) => (at + 1) * step,
      )
    : []
  const pages = [first, ...(await inLanes(rest, page))]
  // An app that built between two pages moves up, and may be in both.
  const projects = [
    ...new Map(
      pages.flatMap((each) => each.projects).map((app) => [app.id, app]),
    ).values(),
  ]
  return { projects, total: Math.max(projects.length, first.total) }
}
