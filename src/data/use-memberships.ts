// Who is in which app, seen from the person. A newer daemon counts a person's
// apps and lists them. An older one answers an app at a time, so this asks
// every app once and keeps the answer until an app's members change.
import type { ProjectRole } from '@oore/client/models'
import {
  addProjectMember,
  listProjectMembers,
  removeProjectMember,
  updateProjectMember,
} from '@oore/client/operations'
import { useQuery } from '@tanstack/solid-query'
import { cache } from './cache'
import { client } from './client'
import { askEither, isMissing } from './either'
import { hasFeature } from './features'
import { inLanes } from './lanes'
import { appsOf, readUserApps, type Membership } from './memberships'
import { mutateActionSettled } from './refresh'
import { session } from './session'
import { everyApp } from './use-every-app'

/** A question per app, so not one to ask at every visit. A change asks it. */
const STALE_MS = 5 * 60_000

/** Every app's members, asked app by app. */
function everyMembership() {
  const api = client()
  const { instance, token } = session()
  const apps = everyApp()
  return {
    // Shaped like a generated key, so a change of members asks it again.
    queryKey: [
      instance.id,
      { _id: 'membersEverywhere', tags: ['Project Members'] },
    ],
    enabled: !!token,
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
          if (isMissing(cause)) {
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
}

/**
 * Every app's members, for a daemon that does not count them. Only people who
 * see every app may ask.
 */
export function useMemberships(wanted: () => boolean) {
  return useQuery(() => {
    const asked = everyMembership()
    return { ...asked, enabled: asked.enabled && wanted() }
  })
}

/** The apps one person was let into. */
export function useUserApps(userId: () => string, wanted: () => boolean) {
  return useQuery(() => {
    const api = client()
    const { instance, token } = session()
    const every = everyMembership()
    const id = userId()
    return {
      queryKey: [
        instance.id,
        // Their role here bounds what they can do in each.
        { _id: 'appsOfUser', tags: ['Project Members', 'Users'] },
        id,
      ],
      enabled: !!token && wanted(),
      queryFn: async ({ signal }: { signal: AbortSignal }) =>
        askEither(
          await hasFeature('user_projects'),
          () => readUserApps(api, id, signal),
          async () => appsOf(await cache.fetchQuery(every), id),
        ),
    }
  })
}

interface Granted {
  userIds: ReadonlyArray<string>
  appIds: ReadonlyArray<string>
  role: ProjectRole
}

/** How many apps a person is in stands beside their name. */
const CHANGED = ['Project Members', 'Users']

/** Lets people into apps, moves them, and takes them out, from any screen. */
export function useMembershipActions() {
  return {
    /** One by one, so a refusal says which of them it stopped at. */
    grant: mutateActionSettled(
      async ({ userIds, appIds, role }: Granted) => {
        for (const project_id of appIds) {
          for (const user_id of userIds) {
            await addProjectMember({
              client: client(),
              path: { project_id },
              body: { user_id, role },
            })
          }
        }
      },
      ...CHANGED,
    ),
    change: mutateActionSettled(
      (sent: { userId: string; appId: string; role: ProjectRole }) =>
        updateProjectMember({
          client: client(),
          path: { project_id: sent.appId, user_id: sent.userId },
          body: { role: sent.role },
        }),
      ...CHANGED,
    ),
    remove: mutateActionSettled(
      (sent: { userId: string; appId: string }) =>
        removeProjectMember({
          client: client(),
          path: { project_id: sent.appId, user_id: sent.userId },
        }),
      ...CHANGED,
    ),
  }
}
