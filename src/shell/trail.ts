// The way from a place to the open page, as the bar over it says it.
import type { UserRole } from '@oore/client/models'
import { links } from '../data/links'
import type { OnScreen } from '../kit/on-screen'
import { isHere, placesFor, settingsFor } from './places'

export interface Step {
  title: string
  href?: string
}

/** The lists an app has a tab of its own for. */
const APP_LISTS = new Map([
  [links.builds(), links.appBuilds],
  [links.releases(), links.appReleases],
])

export function trailOf(
  path: string,
  page: OnScreen | undefined,
  role: UserRole | undefined,
): Array<Step> {
  const settings = path.startsWith('/settings/')
  const root = (settings ? settingsFor(role) : placesFor(role)).find((place) =>
    isHere(path, place.href),
  )
  const last = page ? [{ title: page.name }] : []
  const own = (page?.crumbs ?? []).filter(
    (crumb) => crumb.href && crumb.href !== root?.href,
  )
  const inApp = root && APP_LISTS.get(root.href)
  // Every app has a build #46, so the way to one goes through its app.
  if (page?.app && page.appId && inApp && root.href !== path) {
    return [
      { title: page.app, href: links.app(page.appId) },
      { title: root.title, href: inApp(page.appId) },
      ...last,
    ]
  }
  const trail: Array<Step> = [
    ...(settings ? [{ title: 'Settings' }] : []),
    ...(root && root.href !== path ? [root, ...own] : own),
    ...last,
  ]
  return trail.length > 1 ? trail : []
}
