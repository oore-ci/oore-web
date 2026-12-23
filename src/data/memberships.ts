// Who is in which app, seen from the person, in words. `use-memberships.ts`
// asks the daemon.
import type { OoreClient } from '@oore/client/client'
import type { Project, ProjectRole, User, UserRole } from '@oore/client/models'
import { listUserProjects } from '@oore/client/operations'

export interface Membership {
  app: Pick<Project, 'id' | 'name'>
  userId: string
  role: ProjectRole
}

/** One person's apps from a daemon that lists them, by name. */
export async function readUserApps(
  api: OoreClient,
  userId: string,
  signal?: AbortSignal,
): Promise<Array<Membership>> {
  const { projects } = await listUserProjects({
    client: api,
    path: { user_id: userId },
    signal,
  })
  return projects.map((app) => ({
    app: { id: app.project_id, name: app.project_name },
    userId,
    role: app.role,
  }))
}

/** Everyone but owners and admins is let into apps one by one. */
export function needsApps(role: UserRole): boolean {
  return role === 'developer' || role === 'qa_viewer'
}

export function appsOf(
  memberships: ReadonlyArray<Membership>,
  userId: string,
): Array<Membership> {
  return memberships
    .filter((membership) => membership.userId === userId)
    .toSorted((one, other) => one.app.name.localeCompare(other.app.name))
}

/** Whether only a question per app tells how many this person is in. */
export const uncounted = (
  user: Pick<User, 'role' | 'project_count'>,
): boolean =>
  needsApps(user.role) && (user.project_count ?? undefined) === undefined

/** "3 apps", "Every app", or nothing while nobody knows. */
export function reach(
  user: Pick<User, 'id' | 'role' | 'project_count'>,
  memberships: ReadonlyArray<Membership> | undefined,
): string | undefined {
  if (!needsApps(user.role)) return 'Every app'
  const count =
    user.project_count ?? (memberships && appsOf(memberships, user.id).length)
  if (count === undefined) return undefined
  if (count === 0) return 'No apps'
  return count === 1 ? '1 app' : `${count} apps`
}
