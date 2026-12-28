// The requests of first setup. Each carries the setup session's token and
// asks the daemon again how far setup has got.
import type { OidcConfigureRequest } from '@oore/client/models'
import {
  completeSetup,
  configureOidc,
  setupLocalOwnerCreate,
  setupOidcStart,
  setupOwnerClaimTrustedProxy,
  setupPreferences,
  verifyBootstrapToken,
} from '@oore/client/operations'
import { cache } from './cache'
import { client, clientWith } from './client'
import { leaveFor } from './leaving'
import { queryHasTag } from './live-events'
import { session } from './session'
import { LOCAL_OWNER, SESSION_OVER, type Access } from './setup'
import {
  extendSetupSession,
  forgetSetupSession,
  keepSetupSession,
  setupSession,
} from './setup-session'
import {
  OIDC_FLOW_KEY,
  OIDC_INSTANCE_KEY,
  OIDC_STATE_KEY,
  signIn,
} from './sign-in-actions'

const SETUP = new Set(['Setup'])

/** Resolves once the daemon has said again where setup stands. */
function asked(): Promise<void> {
  return cache.invalidateQueries({
    predicate: (query) => queryHasTag(query, SETUP),
  })
}

function held() {
  const now = setupSession()
  if (!now) throw new Error(SESSION_OVER)
  return clientWith(now.token)
}

async function step(
  work: () => Promise<{ session_expires_at?: number | null }>,
): Promise<void> {
  const answer = await work()
  extendSetupSession(answer.session_expires_at)
  await asked()
}

export async function startSetup(token: string): Promise<void> {
  const answer = await verifyBootstrapToken({
    client: client(),
    body: { token },
  })
  keepSetupSession({
    token: answer.session_token,
    expiresAt: answer.expires_at,
  })
  await asked()
}

export function chooseAccess(access: Access): Promise<void> {
  return step(() =>
    setupPreferences({
      client: held(),
      body:
        access === 'local'
          ? { runtime_mode: 'local' }
          : { runtime_mode: 'remote', remote_auth_mode: access },
    }),
  )
}

export function saveProvider(body: OidcConfigureRequest): Promise<void> {
  return step(() => configureOidc({ client: held(), body }))
}

function createLocalOwner(email: string): Promise<void> {
  return step(() =>
    setupLocalOwnerCreate({
      client: held(),
      body: { email },
    }),
  )
}

export function claimProxyOwner(): Promise<void> {
  return step(() => setupOwnerClaimTrustedProxy({ client: held() }))
}

/** Leaves for the identity provider; `/auth/callback` finishes the proof. */
export async function proveOwner(): Promise<void> {
  const started = await setupOidcStart({
    client: held(),
    body: { redirect_uri: `${location.origin}/auth/callback` },
  })
  sessionStorage.setItem(OIDC_STATE_KEY, started.state)
  sessionStorage.setItem(OIDC_INSTANCE_KEY, session().instance.id)
  sessionStorage.setItem(OIDC_FLOW_KEY, 'setup_owner')
  leaveFor(started.authorization_url)
}

/**
 * Locks setup in. Resolves `true` when the owner is signed in with it, which
 * an Oore without accounts does at once.
 */
export async function finishSetup(access: Access): Promise<boolean> {
  const done = await completeSetup({ client: held() })
  forgetSetupSession()
  let entered = false
  if (access === 'local') {
    const recovery = done.sign_in_capability ?? undefined
    // Setup is over either way, and its last page has the way to sign in.
    entered = await signIn(recovery ? 'recovery' : 'local', { recovery }).catch(
      () => false,
    )
  }
  await asked()
  return entered
}

/** Everything an Oore for one person needs. */
export async function setUpLocal(): Promise<boolean> {
  await chooseAccess('local')
  await createLocalOwner(LOCAL_OWNER)
  return finishSetup('local')
}
