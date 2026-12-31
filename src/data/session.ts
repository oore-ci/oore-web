// Who is signed in, and to which Oore. Reads the browser storage keys the
// React app writes, so both apps share one sign-in on the same origin.
import type { UserRole } from '@oore/client/models'
import { createSignal } from 'solid-js'
import * as v from 'valibot'

export interface Instance {
  id: string
  label: string
  baseUrl: string
}

export interface Session {
  instance: Instance
  /** Absent while signed out. */
  token?: string
  /**
   * The role the daemon gave at sign-in. It decides what the interface asks
   * for; the daemon enforces the policy on every request.
   */
  role?: UserRole
  /** Who signed in, so one person's lists are not shown to the next. */
  userId?: string
}

export const INSTANCES_KEY = 'oore_instances'
export const tokenKey = (instanceId: string) => `oore_auth_token_${instanceId}`
export const expiresKey = (instanceId: string) =>
  `oore_auth_expires_${instanceId}`
export const userKey = (instanceId: string) => `oore_auth_user_${instanceId}`
/** The answers `kept.ts` holds on to between two loads of a tab. */
export const keptKey = (instanceId: string) => `oore_kept_${instanceId}`
export const lastWayKey = (instanceId: string) =>
  `oore_auth_last_method_${instanceId}`
export const lastAtKey = (instanceId: string) =>
  `oore_auth_last_at_${instanceId}`

// The React app keeps more on each entry; what is not read here is kept.
const instancesSchema = v.pipe(
  v.string(),
  v.parseJson(),
  v.looseObject({
    state: v.looseObject({
      activeInstanceId: v.nullish(v.string()),
      instances: v.record(
        v.string(),
        v.looseObject({ id: v.string(), label: v.string(), url: v.string() }),
      ),
    }),
  }),
)

const roles = [
  'owner',
  'admin',
  'developer',
  'qa_viewer',
] satisfies Array<UserRole>

const userSchema = v.pipe(
  v.string(),
  v.parseJson(),
  v.object({ role: v.picklist(roles), user_id: v.optional(v.string()) }),
)

/** The Oore that served this page, for when no other was ever added. */
function sameOrigin(): Instance {
  return { id: 'local', label: location.host, baseUrl: location.origin }
}

/** What the browser keeps about the Oores it was pointed at. */
export function stored() {
  const found = v.safeParse(
    instancesSchema,
    localStorage.getItem(INSTANCES_KEY),
  )
  return found.success ? found.output : undefined
}

export function instanceOf(saved: { id: string; label: string; url: string }) {
  const url = saved.url.trim().replace(/\/+$/, '')
  return {
    id: saved.id,
    label: saved.label,
    baseUrl: !url || url === 'local' ? location.origin : url,
  }
}

function readInstance(): Instance {
  const state = stored()?.state
  const active = state?.activeInstanceId
    ? state.instances[state.activeInstanceId]
    : undefined
  return active ? instanceOf(active) : sameOrigin()
}

function readToken(instanceId: string): string | undefined {
  const token = localStorage.getItem(tokenKey(instanceId))
  const expiresAt = Number(localStorage.getItem(expiresKey(instanceId)))
  if (!token || !Number.isFinite(expiresAt)) return undefined
  return expiresAt * 1000 > Date.now() ? token : undefined
}

/** The sign-in kept for that Oore; nothing when storage is blocked. */
export function localToken(instanceId: string): string | undefined {
  try {
    return readToken(instanceId)
  } catch {
    return undefined
  }
}

function readUser(instanceId: string) {
  const stored = v.safeParse(
    userSchema,
    localStorage.getItem(userKey(instanceId)),
  )
  return stored.success ? stored.output : undefined
}

function signInTo(instance: Instance): Session {
  const token = readToken(instance.id)
  if (!token) return { instance }
  const user = readUser(instance.id)
  return { instance, token, role: user?.role, userId: user?.user_id }
}

function read(): Session {
  try {
    return signInTo(readInstance())
  } catch {
    // Storage is blocked: carry on signed out, against this origin.
    return { instance: sameOrigin() }
  }
}

const [session, setSession] = createSignal<Session>(read())

export { session }

/** A session that storage could not keep: it lasts until the page closes. */
export function holdSession(next: Session): void {
  setSession(next)
}

/**
 * Reads storage again: at boot, after demo mode has seeded it, and after a
 * sign-in or another Oore was written there. Returns what it read: the
 * signal itself changes only once the page has caught up.
 */
export function restoreSession(): Session {
  const next = read()
  setSession(next)
  return next
}

/** What tells one sign-in from the next without repeating its token. */
export function signInOf(instanceId: string): string {
  return localStorage.getItem(expiresKey(instanceId)) ?? ''
}

/** Drops what is kept for a sign-in to that Oore. */
export function forgetSession(instanceId: string): void {
  try {
    localStorage.removeItem(tokenKey(instanceId))
    localStorage.removeItem(expiresKey(instanceId))
    localStorage.removeItem(userKey(instanceId))
    sessionStorage.removeItem(keptKey(instanceId))
  } catch {
    // Storage is blocked: there was nothing kept to forget.
  }
}

/** Who this page was drawn for, also after their session ended. */
let person = session().userId

/**
 * Takes over what another tab did: a new sign-in, or a sign-out. The Oore
 * stays the one this page is about, whichever the other tab went to.
 */
export function followSignIn(): void {
  const now = session()
  person = now.userId ?? person
  const next = signInTo(now.instance)
  if (next.token === now.token) return
  // Someone else: nothing of the person before may stay on the page.
  if (next.token && person && next.userId !== person) location.reload()
  else setSession(next)
}

/** Ends the session that used `token`. A newer session is left alone. */
export function endSession(token: string): void {
  const now = session()
  if (now.token !== token) return
  person = now.userId ?? person
  const kept = localToken(now.instance.id)
  // Another tab has signed in since: its sign-in is not this one's to drop.
  if (kept && kept !== token) {
    followSignIn()
    return
  }
  forgetSession(now.instance.id)
  setSession({ instance: now.instance })
}
