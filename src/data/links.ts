// Where each thing lives. A place that has no screen yet answers undefined,
// and a row without an address is drawn without a link. The step that adds
// the screen fills in its address here, and every row that names it lights
// up at once.
const REPAIRS = ['/settings/sources', '/settings/runners']
/** What the inbox can open beside its own list. */
const OPENS = /^\/(?=(?:builds|releases|approvals)\/[^/?]+(?:\?|$))/
/** These say where in a build someone is, not what its list shows. */
const OWN_WORDS = ['step', 'line', 'run']

/** Which list an address belongs to: "inbox", "builds". */
const listOf = (path: string) => path.split(/[/?]/)[1] || 'inbox'

/** Where someone is: a router's location, or a piece of one. */
type Here = Pick<Location, 'pathname' | 'search'>

export const links = {
  home: (): string => '/',
  /** The list a thing would be in: "/builds" for a build. */
  listOf: (path: string): string => {
    const parts = path.split('/').slice(1, -1)
    if (parts[0] === 'settings' && parts.length > 1)
      return `/${parts.join('/')}`
    return ['apps', 'approvals', 'builds', 'releases'].includes(parts[0])
      ? `/${parts[0]}`
      : '/'
  },
  /** What the list beside is narrowed to: "?show=failed". */
  narrowed: (here: Here): string => {
    const words = new URLSearchParams(here.search)
    for (const word of OWN_WORDS) words.delete(word)
    return words.size > 0 ? `?${words}` : ''
  },
  /**
   * The same thing, opened beside the list that is on screen: under the
   * inbox's own address there, and with the list left as it was narrowed.
   */
  beside: (here: Here, href: string): string => {
    const list = listOf(here.pathname)
    const to = list === 'inbox' ? href.replace(OPENS, '/inbox/') : href
    return listOf(to) === list ? `${to}${links.narrowed(here)}` : to
  },
  build: (buildId: string): string => `/builds/${buildId}`,
  builds: (): string => '/builds',
  buildsBetween: (from: number, to: number): string =>
    `/builds?from=${from}&to=${to}`,
  releases: (): string => '/releases',
  app: (projectId: string): string => `/apps/${projectId}`,
  apps: (): string => '/apps',
  /** The app with its Run build sheet open. */
  run: (projectId: string): string => `/apps/${projectId}?run=1`,
  runPipeline: (projectId: string, pipelineId: string): string =>
    `/apps/${projectId}/pipelines/${pipelineId}?run=1`,
  appBuilds: (projectId: string): string => `/apps/${projectId}?tab=builds`,
  pipeline: (projectId: string, pipelineId: string): string =>
    `/apps/${projectId}/pipelines/${pipelineId}`,
  appSigning: (projectId: string): string => `/apps/${projectId}?tab=settings`,
  appStores: (projectId: string): string => `/apps/${projectId}?tab=settings`,
  appHealth: (projectId: string): string => `/apps/${projectId}?tab=health`,
  appReleases: (projectId: string): string => `/apps/${projectId}?tab=releases`,
  release: (releaseId: string): string => `/releases/${releaseId}`,
  approvals: (): string => '/approvals',
  approval: (approvalId: string): string => `/approvals/${approvalId}`,
  insights: (): string => '/insights',
  runners: (): string => '/settings/runners',
  runner: (runnerId: string): string => `/settings/runners/${runnerId}`,
  users: (): string => '/settings/users',
  /** What one person did, or everybody. */
  auditLog: (by?: string): string =>
    `/settings/audit-log${by ? `?by=${by}` : ''}`,
  user: (userId: string): string => `/settings/users/${userId}`,
  testers: (): string => '/settings/testers',
  channels: (): string => '/settings/notifications',
  channel: (channelId: string): string =>
    `/settings/notifications/${channelId}`,
  sources: (): string => '/settings/sources',
  source: (sourceId: string): string => `/settings/sources/${sourceId}`,
  /**
   * The daemon names the page that repairs an incident. Its address is kept
   * when it is a page this interface has, without the old tab it asked for.
   */
  repair: (repairUrl: string): string | undefined => {
    // Sources used to live under /settings/integrations.
    const path = repairUrl
      .split('?')[0]
      .replace('/settings/integrations', '/settings/sources')
    return REPAIRS.some(
      (known) => path === known || path.startsWith(`${known}/`),
    )
      ? path
      : undefined
  },
}
