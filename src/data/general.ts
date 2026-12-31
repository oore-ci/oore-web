// General settings: who can reach this Oore, how they sign in, and what
// agents and AI may do.
import type {
  AiProvider,
  AiSettings,
  AiSettingsTestResponse,
  ConfigureExternalAccessOidcRequest,
  ExternalAccessNetworkSettings,
  ExternalAccessPreflightResponse,
  GetExternalAccessOidcResponse,
  InstancePreferences,
  RemoteAuthMode,
  TrustedProxySettingsPublic,
  UpdateAiSettingsRequest,
  UpdateExternalAccessNetworkSettingsRequest,
  UpdateInstancePreferencesRequest,
  UpdateTrustedProxySettingsRequest,
} from '@oore/client/models'
import type { Wrong } from './wrong'
import { host } from './sources'
import { wordsIn } from './words'

export const PROVIDERS: Array<{ id: AiProvider; title: string }> = [
  { id: 'anthropic', title: 'Anthropic' },
  { id: 'chatgpt', title: 'ChatGPT plan' },
  { id: 'openai_compatible', title: 'OpenAI compatible' },
]

/** What each provider starts from. */
const FIRST_MODEL = {
  anthropic: 'claude-opus-5-5',
  chatgpt: 'gpt-6.2-sol',
  openai_compatible: '',
} satisfies Record<AiProvider, string>

/** Where a person gets what the ChatGPT plan is used with. */
export const CHATGPT_TOKENS = 'https://chatgpt.com/admin/access-tokens'
export const CODEX_GUIDE =
  'https://docs.oore.build/build/run/explain-failure#use-your-chatgpt-plan'

export const SIGN_INS: Array<{ id: RemoteAuthMode; title: string }> = [
  { id: 'oidc', title: 'OIDC' },
  { id: 'trusted_proxy', title: 'Trusted proxy' },
]

/** What the page's own fields hold; the sheets keep theirs. */
export interface GeneralEdit {
  mcp: boolean
  ai: boolean
  provider: AiProvider
  model: string
  /** Sent only when typed. */
  key: string
  baseUrl: string
  auto: boolean
  /** Crashes hold more than a build's log, so they are asked for apart. */
  crashes: boolean
}

export function generalEdit(
  preferences: InstancePreferences,
  ai: AiSettings | undefined,
): GeneralEdit {
  return {
    mcp: preferences.mcp_enabled,
    ai: ai?.enabled ?? false,
    provider: ai?.provider ?? 'anthropic',
    model: ai?.model ?? '',
    key: '',
    baseUrl: ai?.base_url ?? '',
    auto: ai?.auto_explain ?? false,
    crashes: ai?.explain_crashes ?? false,
  }
}

/** Another provider brings its own model, and takes no key of the last one. */
export function withProvider(
  provider: AiProvider,
  ai: Pick<AiSettings, 'model' | 'provider'> | undefined,
): Pick<GeneralEdit, 'key' | 'model' | 'provider'> {
  return {
    provider,
    model: provider === ai?.provider ? ai.model : FIRST_MODEL[provider],
    key: '',
  }
}

/** Whether the key that is stored is this provider's. */
export const keyKept = (
  ai: Pick<AiSettings, 'has_api_key' | 'provider'> | undefined,
  provider: AiProvider,
): boolean => ai?.has_api_key === true && ai.provider === provider

/** What a provider calls its key. */
export const keyWord = (provider: AiProvider | undefined): string =>
  provider === 'chatgpt' ? 'access token' : 'API key'

/** Saved as one: a key is for one provider. */
export const AI = [
  'ai',
  'provider',
  'model',
  'key',
  'baseUrl',
  'auto',
  'crashes',
] as const

/** How many answers changed, by where they are saved. */
export function unsaved(before: GeneralEdit, now: GeneralEdit) {
  const differs = (key: keyof GeneralEdit) => before[key] !== now[key]
  return {
    preferences: differs('mcp') ? 1 : 0,
    ai: AI.filter(differs).length,
  }
}

export function preferencesBody(
  preferences: Pick<InstancePreferences, 'key_storage_mode'>,
  now: Pick<GeneralEdit, 'mcp'>,
): UpdateInstancePreferencesRequest {
  return {
    key_storage_mode: preferences.key_storage_mode,
    mcp_enabled: now.mcp,
  }
}

/** What stops AI from being saved: it cannot answer without these. */
export function aiError(
  now: GeneralEdit,
  keyStored: boolean,
): [key: keyof GeneralEdit, says: string] | undefined {
  if (!now.ai) return undefined
  if (now.provider === 'openai_compatible' && !isWebAddress(now.baseUrl)) {
    return ['baseUrl', 'Add an address that starts with https://']
  }
  if (now.model.trim() === '') return ['model', 'Name the model']
  return now.key === '' && !keyStored && now.provider !== 'openai_compatible'
    ? ['key', `Add the ${keyWord(now.provider)}`]
    : undefined
}

export function aiBody(now: GeneralEdit): UpdateAiSettingsRequest {
  return {
    enabled: now.ai,
    provider: now.provider,
    model: now.model.trim(),
    api_key: now.key || undefined,
    base_url:
      now.provider === 'openai_compatible' ? now.baseUrl.trim() : undefined,
    auto_explain: now.auto,
    explain_crashes: now.crashes,
  }
}

/** Turns crashes on, or sends them somewhere else than before. */
export const sendsCrashes = (before: GeneralEdit, now: GeneralEdit): boolean =>
  now.ai &&
  now.crashes &&
  !(before.ai && before.crashes && before.provider === now.provider)

/** What an AI is sent about a crash, said before the first one is. */
export const CRASH_SENT =
  'When someone asks about a crash or a non-fatal error, the app name, stack trace, counts, versions, device models and systems go to your AI provider. User IDs, custom keys, logs and your code do not. Emails, long numbers and tokens are removed from error messages, but a name in plain words may remain.'

/** Forgets the key. Where nothing answers without one, AI is turned off. */
export const withoutAiKey = (
  provider: UpdateAiSettingsRequest['provider'],
): UpdateAiSettingsRequest => ({
  api_key: '',
  enabled: provider === 'openai_compatible' ? undefined : false,
})

const AI_SAYS = new Map([
  ['ai_auth_failed', 'The AI does not take this key'],
  ['ai_codex_missing', 'Codex is not on the Oore server yet'],
  ['ai_rate_limited', 'The AI is busy, try again in a minute'],
  ['ai_timeout', 'The AI did not answer in time'],
])

/** What a test of the AI settings found. */
export function aiSaid(test: AiSettingsTestResponse): string {
  if (test.ok) return `${test.model ?? 'The AI'} answers`
  return AI_SAYS.get(test.code ?? '') ?? test.message ?? 'The AI did not answer'
}

/** "12 of 200 today", once AI has been asked today. */
export function aiUse(
  ai: Pick<AiSettings, 'calls_today' | 'daily_limit' | 'enabled'> | undefined,
): string | undefined {
  if (!ai?.enabled || ai.calls_today === 0) return undefined
  return `${ai.calls_today} of ${ai.daily_limit} today`
}

export interface NetworkEdit {
  publicUrl: string
  /** Origins separated by commas. */
  origins: string
  artifactUrl: string
}

export function networkEdit(
  settings: ExternalAccessNetworkSettings,
): NetworkEdit {
  return {
    publicUrl: settings.public_url ?? '',
    origins: settings.allowed_origins.join(', '),
    artifactUrl: settings.artifact_delivery_url ?? '',
  }
}

function isWebAddress(text: string): boolean {
  return URL.canParse(text) && /^https?:\/\//i.test(text)
}

export function networkError(
  edit: NetworkEdit,
): Wrong<NetworkEdit> | undefined {
  const publicUrl = edit.publicUrl.trim()
  if (publicUrl !== '' && !isWebAddress(publicUrl)) {
    return ['publicUrl', 'Start it with https://']
  }
  const artifactUrl = edit.artifactUrl.trim()
  if (artifactUrl !== '' && !isWebAddress(artifactUrl)) {
    return ['artifactUrl', 'Start it with https://']
  }
  const stray = wordsIn(edit.origins).find((origin) => !isWebAddress(origin))
  if (stray) return ['origins', `${stray} is not a web address`]
  return wordsIn(edit.origins).length === 0
    ? ['origins', 'Type at least one origin']
    : undefined
}

export function networkBody(
  edit: NetworkEdit,
): UpdateExternalAccessNetworkSettingsRequest {
  return {
    public_url: edit.publicUrl.trim() || undefined,
    artifact_delivery_url: edit.artifactUrl.trim() || undefined,
    allowed_origins: wordsIn(edit.origins),
  }
}

/** "ci.acme.dev", or nothing before a public address is set. */
export function networkLine(
  settings: Pick<ExternalAccessNetworkSettings, 'public_url'>,
): string | undefined {
  return settings.public_url ? host(settings.public_url) : undefined
}

export interface SignInEdit {
  mode: RemoteAuthMode
  issuer: string
  clientId: string
  clientSecret: string
  header: string
  /** Address ranges separated by commas. */
  proxies: string
  sharedSecret: string
}

export function signInEdit(
  mode: RemoteAuthMode,
  oidc: GetExternalAccessOidcResponse | undefined,
  proxy: TrustedProxySettingsPublic | undefined,
): SignInEdit {
  return {
    mode,
    issuer: oidc?.issuer_url ?? '',
    clientId: oidc?.client_id ?? '',
    clientSecret: '',
    header: proxy?.user_email_header ?? 'x-oore-user-email',
    proxies: (proxy?.trusted_proxy_cidrs ?? []).join(', '),
    sharedSecret: '',
  }
}

export function signInError(edit: SignInEdit): Wrong<SignInEdit> | undefined {
  if (edit.mode === 'trusted_proxy') {
    if (edit.header.trim() === '') return ['header', 'Type the email header']
    return wordsIn(edit.proxies).length === 0
      ? ['proxies', 'Type the proxy address range']
      : undefined
  }
  if (edit.issuer.trim() === '') return ['issuer', 'Type the issuer URL']
  if (!isWebAddress(edit.issuer.trim())) {
    return ['issuer', 'Start it with https://']
  }
  return edit.clientId.trim() === ''
    ? ['clientId', 'Type the client ID']
    : undefined
}

export function oidcBody(edit: SignInEdit): ConfigureExternalAccessOidcRequest {
  return {
    issuer_url: edit.issuer.trim(),
    client_id: edit.clientId.trim(),
    client_secret: edit.clientSecret.trim() || undefined,
  }
}

export function proxyBody(edit: SignInEdit): UpdateTrustedProxySettingsRequest {
  return {
    user_email_header: edit.header.trim(),
    trusted_proxy_cidrs: wordsIn(edit.proxies),
    shared_secret: edit.sharedSecret.trim() || undefined,
  }
}

/** "OIDC · accounts.acme.dev", "Trusted proxy · x-oore-user-email". */
export function signInLine(
  mode: RemoteAuthMode,
  oidc: Pick<GetExternalAccessOidcResponse, 'issuer_url'> | undefined,
  proxy: Pick<TrustedProxySettingsPublic, 'user_email_header'> | undefined,
): string {
  const title = SIGN_INS.find((each) => each.id === mode)?.title ?? mode
  if (mode === 'trusted_proxy') {
    return proxy ? `${title} · ${proxy.user_email_header}` : title
  }
  return oidc ? `${title} · ${host(oidc.issuer_url)}` : title
}

/** The readiness checks that stop external access from being turned on. */
export function blockers(
  preflight: Pick<ExternalAccessPreflightResponse, 'checks'> | undefined,
) {
  return (preflight?.checks ?? []).filter((check) => !check.ok)
}
