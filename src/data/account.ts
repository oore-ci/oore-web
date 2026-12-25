// The signed-in person's own page: who they are and what reaches them.
import type { PersonalBuildEvents, User } from '@oore/client/models'
import { userName, userRole } from './users'

export const BUILD_EVENTS: Array<{ id: PersonalBuildEvents; title: string }> = [
  { id: 'off', title: 'Never' },
  { id: 'failed', title: 'When they fail' },
  { id: 'all', title: 'When they finish' },
]

export function buildEvents(id: string): PersonalBuildEvents | undefined {
  return BUILD_EVENTS.find((choice) => choice.id === id)?.id
}

/** "alex@example.com · Owner", without the email when it is the title. */
export function accountLine(
  user: Pick<User, 'display_name' | 'email' | 'role'>,
): string {
  const role = userRole(user)
  return userName(user) === user.email ? role : `${user.email} · ${role}`
}
