// What a pin of the open page would keep. A place that the sidebar lists
// anyway has none: only one thing, or a list narrowed to some of it.
import type { KeptPlace } from '../data/kept-places'
import type { OnScreen } from '../kit/on-screen'

const APP = /^\/apps\/([^/?]+)$/

export function pinnable(
  page: OnScreen | undefined,
  path: string,
): KeptPlace | undefined {
  if (page?.keeps) return page.keeps
  if (!page?.thing) return undefined
  const app = page.crumbs
    ?.map((crumb) => APP.exec(crumb.href ?? '')?.[1])
    .find(Boolean)
  return { title: page.name, href: path, of: page.app, app: page.appId ?? app }
}
