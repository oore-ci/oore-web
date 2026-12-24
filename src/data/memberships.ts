// Who is in which app, seen from the person. The daemon answers it an app at
// a time, so this asks every app once and keeps the answer until an app's
// members change.
import { isOoreApiError } from '@oore/client/client'
import type { Project, ProjectRole, User, UserRole } from '@oore/client/models'
import {
  addProjectMember,
  listProjectMembers,
  removeProjectMember,
  updateProjectMember,
} from '@oore/client/operations'
import { useQuery } from '@tanstack/solid-query'
import { cache } from './cache'
import { client } from './client'
import { inLanes } from './lanes'
import { mutateActionSettled } from './refresh'
import { session } from './session'
import { everyApp } from './use-every-app'

const NOT_FOUND = 404
/** A question per app, so not one to ask at every visit. A change asks it. */
const STALE_MS = 5 * 60_000

export interface Membership {
  app: Pick<Project, 'id' | 'name'>
  userId: string
  role: ProjectRole
}

/** Every app's members. Only people who see every app may ask. */
export function useMemberships(wanted: () => boolean) {
  return useQuery(() => {
    const api = client()
    const { instance, token } = session()
    const apps = everyApp()
    return {
      // Shaped like a generated key, so a change of members asks it again.
      queryKey: [
        instance.id,
        { _id: 'membersEverywhere', tags: ['Project Members'] },
      ],
      enabled: !!token && wanted(),
      queryFn: async ({ signal }: { signal: AbortSignal }) => {
        const { projects } = await cache.ensureQueryData(apps)
        const found = await inLanes(projects, async ({ id, name }) => {
          const { members } = await listProjectMembers({
            client: api,
            path: { project_id: id },
            signal,
          }).catch((cause: unknown) => {
            // An app deleted since has no members. Any other gap would be
            // read as "not in that app", so the whole answer fails.
            if (isOoreApiError(cause) && cause.status === NOT_FOUND) {
              return { members: [] }
            }
            throw cause
          })
          return members.map((member): Membership => ({
            app: { id, name },
            userId: member.user_id,
            role: member.role,
          }))
        })
        return found.flat()
      },
      staleTime: STALE_MS,
    }
  })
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

/** "3 apps", "Every app", or nothing for somebody who is in none. */
export function reach(
  user: Pick<User, 'id' | 'role'>,
  memberships: ReadonlyArray<Membership> | undefined,
): string | undefined {
  if (!needsApps(user.role)) return 'Every app'
  if (!memberships) return undefined
  const count = appsOf(memberships, user.id).length
  if (count === 0) return 'No apps'
  return count === 1 ? '1 app' : `${count} apps`
}

interface Granted {
  userIds: ReadonlyArray<string>
  appIds: ReadonlyArray<string>
  role: ProjectRole
}

/** Lets people into apps, moves them, and takes them out, from any screen. */
export function useMembershipActions() {
  return {
    /** One by one, so a refusal says which of them it stopped at. */
    grant: mutateActionSettled(async ({ userIds, appIds, role }: Granted) => {
      for (const project_id of appIds) {
        for (const user_id of userIds) {
          await addProjectMember({
            client: client(),
            path: { project_id },
            body: { user_id, role },
          })
        }
      }
    }, 'Project Members'),
    change: mutateActionSettled(
      (sent: { userId: string; appId: string; role: ProjectRole }) =>
        updateProjectMember({
          client: client(),
          path: { project_id: sent.appId, user_id: sent.userId },
          body: { role: sent.role },
        }),
      'Project Members',
    ),
    remove: mutateActionSettled(
      (sent: { userId: string; appId: string }) =>
        removeProjectMember({
          client: client(),
          path: { project_id: sent.appId, user_id: sent.userId },
        }),
      'Project Members',
    ),
  }
}
