import { demoApi } from './api'
import * as z from 'zod'
import type { User } from '@oore/client/models'
import { getDemoPersonaFromRequest } from '../personas'
import { demoState } from '../state'
import {
  nowEpoch,
  demoDelay,
  demoError,
  demoNotFound,
  instanceOnly,
  json,
  matchesQuery,
  paginate,
  parseBody,
  uid,
} from './helpers'

const roleSchema = z.enum(['owner', 'admin', 'developer', 'qa_viewer'])
const inviteUserSchema = z.object({ email: z.string(), role: roleSchema })
const serviceAccountSchema = z.object({
  name: z.string().trim().min(1).max(64),
  role: z.enum(['admin', 'developer', 'qa_viewer']),
})
const updateRoleSchema = z.object({ role: roleSchema })

const requireAdmin = (request: Request): Response | null => {
  const { role } = getDemoPersonaFromRequest(request)
  return role === 'owner' || role === 'admin'
    ? null
    : demoError(
        'You do not have permission to access this resource.',
        'forbidden',
        403,
      )
}

/** As in the daemon, only the owner makes an admin or changes one. */
const requireOwner = (
  request: Request,
  ...roles: Array<string>
): Response | null =>
  roles.includes('admin') && getDemoPersonaFromRequest(request).role !== 'owner'
    ? demoError('Only the owner can do this', 'forbidden', 403)
    : null

/** The apps somebody was let into, and what they can do there. */
const appsOf = (user: User) =>
  demoState.projects.flatMap((project) => {
    const role = demoState.projectRoles[project.id]?.[user.id]
    return role
      ? [
          {
            project_id: project.id,
            project_name: project.name,
            role: user.role === 'qa_viewer' ? ('viewer' as const) : role,
          },
        ]
      : []
  })

const opensAll = (user: User) => user.role === 'owner' || user.role === 'admin'

export const userHandlers = [
  demoApi.listUsers(async ({ request }) => {
    await demoDelay(150)
    const forbidden = requireAdmin(request)
    if (forbidden) return forbidden
    const sp = new URL(request.url).searchParams
    const query = sp.get('q')
    const sort = sp.get('sort') ?? 'created_at'
    const dir = sp.get('direction') === 'asc' ? 1 : -1
    const kind = sp.get('kind')
    const sortVal = (u: (typeof demoState.users)[number]) =>
      String(
        sort === 'email'
          ? u.email
          : sort === 'role'
            ? u.role
            : sort === 'status'
              ? u.status
              : u.created_at,
      )
    const users = demoState.users
      .filter(
        (u) =>
          (!kind || (u.kind ?? 'person') === kind) &&
          matchesQuery(query, [u.email, u.display_name, u.role, u.status]),
      )
      .sort((a, b) => dir * sortVal(a).localeCompare(sortVal(b)))
    const page = paginate(users, sp, 20, 100)
    return json({
      users: page.items.map((user) => ({
        ...user,
        project_count: opensAll(user)
          ? demoState.projects.length
          : appsOf(user).length,
      })),
      total: page.total,
    })
  }),

  demoApi.listUserProjects(async ({ params, request }) => {
    await demoDelay(150)
    const forbidden = requireAdmin(request)
    if (forbidden) return forbidden
    const user = demoState.users.find((c) => c.id === params.user_id)
    if (!user) return demoNotFound('User')
    return json({
      all_projects: opensAll(user),
      projects: appsOf(user).toSorted((one, other) =>
        one.project_name.localeCompare(other.project_name),
      ),
    })
  }),

  demoApi.inviteUser(
    instanceOnly('users:invite', 300, async ({ request }) => {
      const body = await parseBody(request, inviteUserSchema)
      const denied = requireOwner(request, body.role)
      if (denied) return denied
      const now = nowEpoch()
      const user = {
        id: uid('usr-demo-new'),
        email: body.email,
        role: body.role,
        status: 'invited' as const,
        created_at: now,
        updated_at: now,
      }
      demoState.users.push(user)
      return json({ user }, 201)
    }),
  ),

  demoApi.createServiceAccount(async ({ request }) => {
    await demoDelay(300)
    const forbidden = requireAdmin(request)
    if (forbidden) return forbidden
    const body = await parseBody(request, serviceAccountSchema)
    const denied = requireOwner(request, body.role)
    if (denied) return denied
    if (
      demoState.users.some(
        (u) =>
          u.kind === 'service' &&
          u.display_name?.toLowerCase() === body.name.toLowerCase(),
      )
    ) {
      return demoError(
        `A service account named ${body.name} already exists`,
        'service_account_exists',
        409,
      )
    }
    const id = uid('usr-demo-svc')
    const now = nowEpoch()
    const user = {
      id,
      email: `service-account+${id}@oore.invalid`,
      display_name: body.name,
      role: body.role,
      status: 'active' as const,
      kind: 'service' as const,
      created_at: now,
      updated_at: now,
    }
    demoState.users.push(user)
    return json({ user }, 201)
  }),

  demoApi.updateUserRole(
    instanceOnly('users:write', 200, async ({ params, request }) => {
      const body = await parseBody(request, updateRoleSchema)
      const user = demoState.users.find((c) => c.id === params.user_id)
      if (!user) return demoNotFound('User')
      const denied = requireOwner(request, body.role, user.role)
      if (denied) return denied
      user.role = body.role
      user.updated_at = nowEpoch()
      return json({ user })
    }),
  ),

  demoApi.reEnableUser(
    instanceOnly('users:enable', 200, ({ params, request }) => {
      const user = demoState.users.find((c) => c.id === params.user_id)
      if (!user) return demoNotFound('User')
      const denied = requireOwner(request, user.role)
      if (denied) return denied
      user.status = 'active'
      user.updated_at = nowEpoch()
      return json({ user })
    }),
  ),

  demoApi.deleteUser(
    instanceOnly('users:delete', 200, ({ params, request }) => {
      const user = demoState.users.find((c) => c.id === params.user_id)
      if (!user) return demoNotFound('User')
      const denied = requireOwner(request, user.role)
      if (denied) return denied
      user.status = 'disabled'
      user.updated_at = nowEpoch()
      return json({ ok: true })
    }),
  ),
]
