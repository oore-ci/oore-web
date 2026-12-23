// API tokens in words: what one may do, who it acts as, and whether it
// still works.
import type {
  ApiTokenSummary,
  CreateApiTokenRequest,
  TokenAbility,
  UserRole,
} from '@oore/client/models'
import { span } from './time'

const DAY = 86_400

export const ABILITIES: Array<{ id: TokenAbility; title: string }> = [
  { id: 'read', title: 'Read' },
  { id: 'read_admin', title: 'Read admin data' },
  { id: 'build', title: 'Build' },
  { id: 'release_operate', title: 'Pause and halt releases' },
  { id: 'release_manage', title: 'Manage releases' },
  { id: 'manage', title: 'Manage settings' },
]

/** Whether calls that need the ability can wait for a person. Reads never do. */
export function canAskFirst(ability: string): boolean {
  return ability !== 'read' && ability !== 'read_admin'
}

export function abilityTitle(ability: TokenAbility): string {
  return ABILITIES.find((each) => each.id === ability)?.title ?? ability
}

export const EXPIRIES = [
  { id: '30', title: '30 days' },
  { id: '90', title: '90 days' },
  { id: '365', title: '1 year' },
  { id: 'never', title: 'Never' },
]

/** Roles from the most a token can hold to the least. */
const RANKED: Array<{ id: UserRole; title: string }> = [
  { id: 'owner', title: 'Owner' },
  { id: 'admin', title: 'Admin' },
  { id: 'developer', title: 'Developer' },
  { id: 'qa_viewer', title: 'Tester' },
]

function rank(role: UserRole | undefined): number {
  const at = RANKED.findIndex((each) => each.id === role)
  return at === -1 ? RANKED.length - 1 : at
}

/**
 * The roles a new token can hold: none above the person making it, and
 * none above the service account it acts as.
 */
export function tokenRoles(own: UserRole | undefined, account?: UserRole) {
  const ceiling = Math.max(rank(own), account ? rank(account) : 0)
  return RANKED.slice(ceiling)
}

interface TokenReach {
  line: string
  names?: string
}

/**
 * The apps a token works in. One that is kept to some apps says so even when
 * their names are not known here, for it must never read as "All apps".
 */
export function tokenReach(
  token: Pick<ApiTokenSummary, 'project_ids'>,
  apps: ReadonlyArray<{ id: string; name: string }>,
): TokenReach {
  const ids = token.project_ids ?? []
  if (ids.length === 0) return { line: 'All apps' }
  const names = ids
    .flatMap((id) => apps.find((app) => app.id === id)?.name ?? [])
    .toSorted((one, other) => one.localeCompare(other))
  if (ids.length === 1) return { line: names[0] ?? '1 app' }
  return { line: `${ids.length} apps`, names: names.join(', ') || undefined }
}

/** The form for a new token. */
export interface TokenEdit {
  name: string
  /** A service account's id, or '' for the person themselves. */
  actsAs: string
  role: UserRole
  expiry: string
  abilities: Array<string>
  /** Abilities that wait for a person before each call. */
  asks: Array<string>
  /** Apps the token is kept to. None means every app the role reaches. */
  apps: Array<string>
}

export function newToken(role: UserRole): TokenEdit {
  return {
    name: '',
    actsAs: '',
    role,
    expiry: '90',
    abilities: ['read', 'build'],
    asks: [],
    apps: [],
  }
}

/** What a new runner signs in with, once: adding one is a setting. */
export function runnerToken(): TokenEdit {
  return {
    ...newToken('admin'),
    name: 'New runner',
    expiry: '30',
    abilities: ['read', 'manage'],
  }
}

function abilities(ids: ReadonlyArray<string>): Array<TokenAbility> {
  return ABILITIES.filter((each) => ids.includes(each.id)).map(
    (each) => each.id,
  )
}

export function tokenBody(
  edit: TokenEdit,
  nowSeconds: number,
): CreateApiTokenRequest {
  const held = abilities(edit.abilities)
  return {
    name: edit.name.trim(),
    role: edit.role,
    expires_at:
      edit.expiry === 'never'
        ? undefined
        : nowSeconds + Number(edit.expiry) * DAY,
    abilities: held,
    // Only an ability the token holds can ask first.
    approval_abilities: abilities(edit.asks).filter((ability) =>
      held.includes(ability),
    ),
    project_ids: edit.apps,
    service_account_id: edit.actsAs || undefined,
  }
}

export function works(
  token: Pick<ApiTokenSummary, 'is_expired' | 'is_revoked'>,
): boolean {
  return !token.is_expired && !token.is_revoked
}

export function tokenRole(token: Pick<ApiTokenSummary, 'role'>) {
  return RANKED.find((each) => each.id === token.role)?.title
}

/** "Build, read". The most it can do comes first, so a narrow column never hides it. */
export function abilitiesLine(
  token: Pick<ApiTokenSummary, 'abilities'>,
): string {
  const held = new Set(token.abilities)
  return ABILITIES.toReversed()
    .filter(({ id }) => held.has(id))
    .map(({ title }, at) => (at ? title.toLowerCase() : title))
    .join(', ')
}

/** What a person is asked about first: "Asks first: Build". */
export function asksLine(
  token: Pick<ApiTokenSummary, 'approval_abilities'>,
): string | undefined {
  const asks = (token.approval_abilities ?? []).map(abilityTitle).join(', ')
  return asks ? `Asks first: ${asks}` : undefined
}

export function tokenWord(
  token: Pick<ApiTokenSummary, 'is_expired' | 'is_revoked'>,
): string {
  if (token.is_revoked) return 'Revoked'
  return token.is_expired ? 'Expired' : 'Active'
}

/** With this many days left, whoever uses it should have a new one. */
const SOON = 7 * DAY

/** How much of its life a token has left, for one that ends. */
export function tokenLife(
  token: Pick<ApiTokenSummary, 'created_at' | 'expires_at'>,
  nowSeconds: number,
) {
  if (!token.expires_at) return undefined
  const left = Math.max(0, token.expires_at - nowSeconds)
  return {
    left: span(left),
    share: left / Math.max(1, token.expires_at - token.created_at),
    soon: left < SOON,
  }
}

/** Tokens that work first, newest first within each group. */
export function sortedTokens(
  tokens: ReadonlyArray<ApiTokenSummary>,
): Array<ApiTokenSummary> {
  return tokens.toSorted(
    (one, other) =>
      Number(works(other)) - Number(works(one)) ||
      other.created_at - one.created_at,
  )
}
