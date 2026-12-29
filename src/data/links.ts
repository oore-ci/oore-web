// Where each thing lives. A place that has no screen yet answers undefined,
// and a row without an address is drawn without a link. The step that adds
// the screen fills in its address here, and every row that names it lights
// up at once.
const REPAIRS = ['/settings/sources', '/settings/runners']
export const links = {
  /** The list a thing would be in: "/builds" for a build. */
  listOf: (path: string): string => {
    const parts = path.split('/').slice(1, -1)
    if (parts[0] === 'settings' && parts.length > 1)
      return `/${parts.join('/')}`
    return ['apps', 'approvals', 'builds', 'releases'].includes(parts[0])
      ? `/${parts[0]}`
      : '/'
  },
  build: (buildId: string): string => `/builds/${buildId}`,
  builds: (): string => '/builds',
  failedBuilds: (): string => '/builds?show=failed',
  buildsLike: (words: string): string =>
    `/builds?q=${encodeURIComponent(words)}`,
  buildsBetween: (from: number, to: number): string =>
    `/builds?from=${from}&to=${to}`,
  releases: (): string => '/releases',
  app: (projectId: string): string => `/apps/${projectId}`,
  apps: (): string => '/apps',
  /** The app with its Run build sheet open. */
  run: (projectId: string): string => `/apps/${projectId}?run=1`,
  /** The app with its Add pipeline sheet open. */
  addPipeline: (projectId: string): string => `/apps/${projectId}?add=pipeline`,
  runPipeline: (projectId: string, pipelineId: string): string =>
    `/apps/${projectId}/pipelines/${pipelineId}?run=1`,
  appBuilds: (projectId: string): string => `/apps/${projectId}?tab=builds`,
  pipeline: (projectId: string, pipelineId: string): string =>
    `/apps/${projectId}/pipelines/${pipelineId}`,
  /** A file of the repository, where its host is known. */
  repositoryFile: (
    host: string | null | undefined,
    repository: string | null | undefined,
    branch: string | null | undefined,
    path: string,
  ): string | undefined =>
    host && repository
      ? `${host}/${repository}/blob/${branch ?? 'HEAD'}/${path}`
      : undefined,
  appCredentials: (projectId: string): string =>
    `/apps/${projectId}?tab=settings`,
  /** Where the app's releases go, with the accounts they go through. */
  appStores: (projectId: string): string => `/apps/${projectId}?tab=releases`,
  appHealth: (projectId: string): string => `/apps/${projectId}?tab=health`,
  /** A crash is known by its store too: each has a Firebase app of its own. */
  crash: (
    projectId: string,
    store: string,
    crashId: string,
    version?: string,
  ): string =>
    `/apps/${projectId}/crashes/${store}/${encodeURIComponent(crashId)}${
      version ? `?version=${encodeURIComponent(version)}` : ''
    }`,
  appReleases: (projectId: string): string => `/apps/${projectId}?tab=releases`,
  release: (releaseId: string): string => `/releases/${releaseId}`,
  approvals: (): string => '/approvals',
  approval: (approvalId: string): string => `/approvals/${approvalId}`,
  storesOver: (): string => '/health?tab=crashes&show=over',
  storesUnreadable: (): string => '/health?tab=crashes&show=unreadable',
  secrets: (): string => '/settings/secrets',
  storeAccounts: (): string => '/settings/store-accounts',
  /** One key, among all of them or inside the app that uses it. */
  credential: (id: string, projectId?: string, account = false): string =>
    projectId
      ? `/apps/${projectId}/credentials/${id}`
      : `/settings/${account ? 'store-accounts' : 'secrets'}/${id}`,
  general: (): string => '/settings/general',
  runners: (): string => '/settings/runners',
  addRunner: (): string => '/settings/runners/new',
  runner: (runnerId: string): string => `/settings/runners/${runnerId}`,
  users: (): string => '/settings/users',
  /** What one person did, or everybody. */
  auditLog: (by?: string): string =>
    `/settings/audit-log${by ? `?by=${by}` : ''}`,
  user: (userId: string): string => `/settings/users/${userId}`,
  testers: (): string => '/testers',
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
