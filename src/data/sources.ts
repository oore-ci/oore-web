// Sources: where Oore reads code from. A GitHub App, a GitLab host, or a
// folder on the machine Oore runs on.
import type {
  GitLabCredentialStatus,
  GitLabStartRequest,
  Integration,
  ScmProvider,
} from '@oore/client/models'
import type { StateName } from '../kit'
import type { Wrong } from './wrong'
import { joinMeta } from './words'

export const KINDS: Array<{ id: ScmProvider; title: string }> = [
  { id: 'github', title: 'GitHub' },
  { id: 'gitlab', title: 'GitLab' },
  { id: 'local_git', title: 'Local folder' },
]

/** Folders are for an Oore that runs on the Mac they are on. */
export const kindsFor = (folder: boolean) =>
  folder ? KINDS : KINDS.filter((kind) => kind.id !== 'local_git')

export function sourceKind(id: string): ScmProvider | undefined {
  return KINDS.find((each) => each.id === id)?.id
}

export const SIGN_INS = [
  { id: 'personal_token', title: 'Access token' },
  { id: 'oauth_app', title: 'OAuth app' },
]

export function sourceName(
  source: Pick<Integration, 'display_name' | 'provider'>,
): string {
  return source.display_name || sourceKindTitle(source) || 'Source'
}

export function host(url: string): string {
  try {
    return new URL(url).host || url
  } catch {
    return url
  }
}

/** "GitLab · gitlab.acme.dev". A folder is just "Local folder". */
export function sourceLine(
  source: Pick<Integration, 'host_url' | 'provider'>,
): string {
  return joinMeta(
    sourceKindTitle(source),
    source.provider === 'local_git' ? undefined : host(source.host_url),
  )
}

type Standing = Pick<
  Integration,
  'auth_mode' | 'provider' | 'status' | 'status_reason'
>

/** An OAuth source that was never authorized, or lost its authorization. */
export function needsAuthorization(source: Standing): boolean {
  return (
    source.provider === 'gitlab' &&
    source.auth_mode === 'oauth_app' &&
    source.status !== 'active'
  )
}

/** Why builds cannot read code from a source, or nothing. */
export function sourceTrouble(source: Standing): string | undefined {
  if (source.status === 'inactive') return 'Not authorized yet'
  if (source.status !== 'error') return undefined
  switch (source.status_reason) {
    case 'expired':
      return 'Access token expired'
    case 'rejected':
      return 'Access token rejected'
    case 'refresh_failed':
      return 'Authorization could not be renewed'
    default:
      return 'Saved credentials do not work'
  }
}

export function sourceState(source: Standing): StateName {
  if (source.status === 'error') return 'bad'
  return source.status === 'inactive' ? 'need' : 'ok'
}

export function sourceWord(source: Standing): string {
  if (source.status === 'error') return 'Error'
  return source.status === 'inactive' ? 'Not ready' : 'Active'
}

export function sourceKindTitle(source: Pick<Integration, 'provider'>): string {
  return KINDS.find((each) => each.id === source.provider)?.title ?? ''
}

export function sourceHost(
  source: Pick<Integration, 'host_url' | 'provider'>,
): string {
  return source.provider === 'local_git'
    ? source.host_url
    : host(source.host_url)
}

/** How Oore proves itself to the provider. */
export function signInTitle(source: Pick<Integration, 'auth_mode'>): string {
  if (source.auth_mode === 'github_app') return 'GitHub App'
  if (source.auth_mode === 'local_path') return 'Folder'
  return SIGN_INS.find((each) => each.id === source.auth_mode)?.title ?? ''
}

/** Where the provider manages what Oore may read. */
export function manage(
  source: Pick<Integration, 'app_slug' | 'host_url' | 'provider'>,
  installations: number,
) {
  if (source.provider === 'gitlab') {
    return { title: 'Open GitLab', href: source.host_url }
  }
  if (source.provider !== 'github' || !source.app_slug) return undefined
  const apps = `https://github.com/apps/${source.app_slug}/installations`
  return installations > 0
    ? { title: 'Manage on GitHub', href: `${apps}/select_target` }
    : { title: 'Install on GitHub', href: `${apps}/new` }
}

/** A GitLab host as its origin, or nothing when it is not one. */
export function gitlabHost(text: string): string | undefined {
  try {
    const url = new URL(text.trim())
    const plain =
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      url.hostname !== '' &&
      url.username === '' &&
      url.password === '' &&
      url.search === '' &&
      url.hash === '' &&
      /^\/+$/u.test(url.pathname)
    return plain ? url.origin : undefined
  } catch {
    return undefined
  }
}

export const TOKEN_SCOPES =
  'The api scope lets Oore show each build on its commit. With read_user, read_api and read_repository it only reads.'

/** GitLab's page for a new token, filled in with what Oore needs. */
export function tokenPage(typed: string): string | undefined {
  const origin = gitlabHost(typed)
  return (
    origin &&
    `${origin}/-/user_settings/personal_access_tokens?name=Oore&scopes=api,read_repository`
  )
}

/** The addresses a provider calls Oore on. */
export function endpoints(
  publicUrl: string | null | undefined,
  origin: string,
) {
  const base = (publicUrl?.trim() || origin).replace(/\/+$/, '')
  return {
    gitlabCallback: `${base}/v1/integrations/gitlab/callback`,
    gitlabWebhook: `${base}/v1/webhooks/gitlab`,
    githubWebhook: `${base}/v1/webhooks/github`,
  }
}

export interface SourceEdit {
  kind: ScmProvider
  host: string
  signIn: string
  token: string
  clientId: string
  clientSecret: string
  path: string
  name: string
}

export function newSource(kind: ScmProvider): SourceEdit {
  return {
    kind,
    host: 'https://gitlab.com',
    signIn: 'personal_token',
    token: '',
    clientId: '',
    clientSecret: '',
    path: '',
    name: '',
  }
}

/** What stops a source from being connected, or nothing. */
export function sourceError(
  edit: SourceEdit,
  remote: boolean,
): Wrong<SourceEdit> | undefined {
  if (edit.kind === 'local_git') {
    return edit.path.trim() === '' ? ['path', 'Type the folder'] : undefined
  }
  if (!remote) return ['kind', 'Turn on external access in General first']
  if (edit.kind === 'github') return undefined
  if (!gitlabHost(edit.host))
    return ['host', 'Type a host like https://gitlab.com']
  if (edit.signIn === 'personal_token') {
    return edit.token.trim() === ''
      ? ['token', 'Paste the access token']
      : undefined
  }
  if (edit.clientId.trim() === '')
    return ['clientId', 'Paste the application ID']
  return edit.clientSecret.trim() === ''
    ? ['clientSecret', 'Paste the secret']
    : undefined
}

export function gitlabBody(edit: SourceEdit): GitLabStartRequest {
  const token = edit.signIn === 'personal_token'
  return {
    host_url: gitlabHost(edit.host) ?? edit.host.trim(),
    auth_mode: token ? 'personal_token' : 'oauth_app',
    access_token: token ? edit.token.trim() : undefined,
    client_id: token ? undefined : edit.clientId.trim(),
    client_secret: token ? undefined : edit.clientSecret.trim(),
  }
}

/** What a check of a GitLab token found, as one line. */
export function tokenSaid(status: GitLabCredentialStatus): string {
  switch (status) {
    case 'valid':
      return 'The token works'
    case 'expiring':
      return 'The token works but expires soon'
    case 'expired':
      return 'The token expired'
    case 'rejected':
      return 'GitLab rejected the token'
    case 'unknown':
      return 'GitLab could not be reached'
  }
}
