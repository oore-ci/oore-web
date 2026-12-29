// Pages that moved since the React app, and since. The old addresses are in bookmarks,
// in messages Oore sent, and in what the daemon answers after GitHub or
// GitLab says yes, so they keep opening. No page lives at an old address,
// so the not-found page asks here, and the table stays out of what every
// page downloads first.
const MOVED = [
  ['/projects', '/apps'],
  ['/settings/integrations', '/settings/sources'],
  ['/settings/store-credentials', '/settings/store-accounts'],
  ['/settings/retention', '/settings/artifacts'],
  ['/settings/preferences', '/settings/general'],
  ['/settings/testers', '/testers'],
  ['/insights', '/health'],
  // For a while builds, releases and approvals opened beside an inbox.
  ['/inbox', ''],
] as const

/** The new path of a page that moved, or nothing when it did not. */
export function movedPath(pathname: string): string | undefined {
  if (pathname === '/settings' || pathname === '/settings/') {
    return '/settings/general'
  }
  // One page held a person's notifications and how their browser looks.
  if (pathname === '/account') return '/account/notifications'
  // A pipeline was edited on a page of its own; its page does that now.
  const edited = /^\/(?:projects|apps)(\/[^/]+\/pipelines\/[^/]+)\/edit$/.exec(
    pathname,
  )
  if (edited) return `/apps${edited[1]}`
  for (const [from, to] of MOVED) {
    if (pathname === from) return to || '/'
    if (pathname.startsWith(`${from}/`)) {
      // Adding a pipeline was a page; it is a sheet on the app now.
      return `${to}${pathname.slice(from.length)}`.replace(
        /\/pipelines\/new$/,
        '',
      )
    }
  }
  return undefined
}
