// The people and service accounts of this instance, in words.
import type { User, UserRole } from '@oore/client/models'

const ROLE = {
  owner: 'Owner',
  admin: 'Admin',
  developer: 'Developer',
  qa_viewer: 'QA viewer',
} satisfies Record<UserRole, string>

/** The roles a person can be given. There is one owner, set at setup. */
export const GIVEN_ROLES: Array<{ id: UserRole; title: string }> = [
  { id: 'admin', title: ROLE.admin },
  { id: 'developer', title: ROLE.developer },
  { id: 'qa_viewer', title: ROLE.qa_viewer },
]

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

/** The roles an account could move to from the one it has. */
export function otherRoles(user: Pick<User, 'role' | 'status'>) {
  return user.role === 'owner' || user.status === 'disabled'
    ? []
    : GIVEN_ROLES.filter((role) => role.id !== user.role)
}

export function split(users: ReadonlyArray<User>) {
  return {
    people: users.filter((user) => !isService(user)),
    services: users.filter(isService),
  }
}
