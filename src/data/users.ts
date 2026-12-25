// The people and service accounts of this instance, in words.
import type { User, UserRole } from '@oore/client/models'

const ROLE = {
  owner: 'Owner',
  admin: 'Admin',
  developer: 'Developer',
  qa_viewer: 'Tester',
} satisfies Record<UserRole, string>

/** The roles a person can be given. There is one owner, set at setup. */
export const GIVEN_ROLES: Array<{ id: UserRole; title: string }> = [
  { id: 'admin', title: ROLE.admin },
  { id: 'developer', title: ROLE.developer },
  { id: 'qa_viewer', title: ROLE.qa_viewer },
]

/** Those the person signed in can give: only the owner makes an admin. */
export const rolesGivenBy = (giver: UserRole | undefined) =>
  GIVEN_ROLES.filter((role) => role.id !== 'admin' || giver === 'owner')

export function userRole(user: Pick<User, 'role'>): string {
  return ROLE[user.role]
}

export function givenRole(id: string): UserRole | undefined {
  return GIVEN_ROLES.find((role) => role.id === id)?.id
}

export function isService(user: Pick<User, 'kind'>): boolean {
  return user.kind === 'service'
}

/** A person by name, or by email until they have one. */
export function userName(user: Pick<User, 'display_name' | 'email'>): string {
  return user.display_name?.trim() || user.email
}

/**
 * What to call somebody whose name the reader may not look up: "Jane Doe" for
 * jane.doe@acme.dev. An address is never shown to a colleague; what is no
 * address, such as a login, is said as it is.
 */
export function nameFrom(email: string): string {
  if (!email.includes('@')) return email
  const words = email
    .slice(0, email.indexOf('@'))
    // What the daemon writes for a service account, before its id.
    .replace(/^(service-account)\+.*/, '$1')
    .split(/[._+-]+/)
    .filter(Boolean)
  return (
    words.map((word) => word[0].toUpperCase() + word.slice(1)).join(' ') ||
    'Somebody'
  )
}

/** What to call the person behind an email. */
export type Named = (email: string) => string

/** Nobody looked up: the email is the name. */
export const byEmail: Named = (email) => email

/** The email beside a name; nothing when the email is the name. */
export function userEmail(
  user: Pick<User, 'display_name' | 'email' | 'kind'>,
): string | undefined {
  return isService(user) || userName(user) === user.email
    ? undefined
    : user.email
}

/** What is unusual about an account: it has not joined, or is switched off. */
export function userStanding(user: Pick<User, 'status'>): string | undefined {
  if (user.status === 'invited') return 'Invited'
  return user.status === 'disabled' ? 'Disabled' : undefined
}

/** When a person joined; nothing while they only have an invitation. */
export function joinedAt(
  user: Pick<User, 'status' | 'created_at'>,
): number | undefined {
  return user.status === 'invited' ? undefined : user.created_at
}

/** "Invited 2 people", "Invited sam@acme.dev". */
export function invitedLine(emails: ReadonlyArray<string>): string {
  return `Invited ${emails.length === 1 ? emails[0] : `${emails.length} people`}`
}

/** The roles an account could move to from the one it has. */
export function otherRoles(
  user: Pick<User, 'role' | 'status'>,
  giver: UserRole | undefined,
) {
  return user.role === 'owner' || user.status === 'disabled'
    ? []
    : rolesGivenBy(giver).filter((role) => role.id !== user.role)
}

/** Emails as people paste them: a line each, or commas between. */
export function emailsIn(text: string): Array<string> {
  return [
    ...new Set(
      text
        .split(/[\s,;]+/)
        .map((each) => each.trim().toLowerCase())
        .filter(Boolean),
    ),
  ]
}

/** What does not look like an email, so it can be said before it is sent. */
export function notEmail(emails: ReadonlyArray<string>): string | undefined {
  return emails.find((email) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
}

export function split(users: ReadonlyArray<User>) {
  const byName = users.toSorted((a, b) =>
    userName(a).localeCompare(userName(b)),
  )
  return {
    people: byName.filter((user) => !isService(user)),
    services: byName.filter(isService),
  }
}
