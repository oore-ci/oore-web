import { HttpResponse } from 'msw'
import type {
  InboxItem,
  NotificationPreferences,
  WebPushSubscriptionRequest,
  WebPushUnsubscribeRequest,
} from '@oore/client/models'
import { demoApi } from './api'
import { getDemoPersonaFromRequest, getDemoProjectRole } from '../personas'
import { joinMeta } from '../../data/words'
import { demoState } from '../state'
import { canApprove, findEnv } from './environments'
import { demoDelay, json } from './helpers'

const DEFAULT_PREFS: NotificationPreferences = {
  my_builds: 'failed',
  approvals: true,
  followed_releases: true,
  email: false,
  browser: true,
  weekly_digest: false,
}
const projectName = (id: string) =>
  demoState.projects.find((p) => p.id === id)?.name ?? 'App'
const pipelineName = (id: string) =>
  demoState.pipelines.find((p) => p.id === id)?.name
const prefsResponse = (
  email: string,
  preferences: NotificationPreferences,
) => ({
  preferences,
  email_available: demoState.notificationChannels.some(
    (c) => c.channel_type === 'email' && c.enabled,
  ),
  email_address: email,
})

function inboxFor(request: Request): Array<InboxItem> {
  const persona = getDemoPersonaFromRequest(request)
  const items: Array<InboxItem> = []
  for (const b of demoState.builds) {
    const role = getDemoProjectRole(persona, b.project_id)
    if (!role) continue
    const base = {
      detail: joinMeta(pipelineName(b.pipeline_id), b.branch),
      project_id: b.project_id,
      project_name: projectName(b.project_id),
      build_id: b.id,
    }
    if (b.approval?.state === 'pending' && role === 'maintainer') {
      items.push({
        ...base,
        id: `approval:${b.id}`,
        kind: 'approval',
        title: `Build #${b.build_number} waits for your approval`,
        at: b.approval.requested_at ?? b.created_at,
      })
    }
  }
  for (const p of demoState.promotions) {
    const env = findEnv(p.environment_id)
    if (p.state !== 'pending' || !env || !canApprove(persona, env)) continue
    items.push({
      id: `promotion:${p.id}`,
      kind: 'approval',
      title: `${p.version_name} to ${env.name} waits for your approval`,
      detail: `${env.store === 'app_store' ? 'App Store' : 'Google Play'} · ${env.track}`,
      project_id: env.project_id,
      project_name: projectName(env.project_id),
      release_id: p.source_release_id,
      at: p.created_at,
    })
  }
  return items.sort((a, b) => b.at - a.at).slice(0, 50)
}

/** A key browsers accept; nothing is ever sent with it. */
const PUSH_KEY =
  'BDIOBoxBQ3OESv3Pu6NWa5SVN5MU-WMkSGNahFOmVFvJ4FnQd-0ioSX9V1XCAo_rwKw70bedG4bjRm86aely-Jk'
const pushEndpoints = new Map<string, Set<string>>()
const endpointsOf = (request: Request) => {
  const { userId } = getDemoPersonaFromRequest(request)
  const found = pushEndpoints.get(userId) ?? new Set<string>()
  pushEndpoints.set(userId, found)
  return found
}

export const personalHandlers = [
  demoApi.getWebPushConfig(async ({ request }) => {
    await demoDelay(80)
    const endpoint = new URL(request.url).searchParams.get('endpoint')
    return json({
      public_key: PUSH_KEY,
      subscribed: endpoint !== null && endpointsOf(request).has(endpoint),
    })
  }),

  demoApi.subscribeWebPush(async ({ request }) => {
    await demoDelay(120)
    const { endpoint }: WebPushSubscriptionRequest = await request.json()
    endpointsOf(request).add(endpoint)
    return new HttpResponse(null, { status: 204 })
  }),

  demoApi.unsubscribeWebPush(async ({ request }) => {
    await demoDelay(120)
    const { endpoint }: WebPushUnsubscribeRequest = await request.json()
    endpointsOf(request).delete(endpoint)
    return new HttpResponse(null, { status: 204 })
  }),

  demoApi.sendTestWebPush(async () => {
    await demoDelay(120)
    return new HttpResponse(null, { status: 202 })
  }),

  demoApi.sendWeeklyDigest(async () => {
    await demoDelay(600)
    return new HttpResponse(null, { status: 202 })
  }),

  demoApi.getNotificationPreferences(async ({ request }) => {
    await demoDelay(100)
    const p = getDemoPersonaFromRequest(request)
    return json(
      prefsResponse(
        p.email,
        demoState.notificationPreferences.get(p.userId) ?? DEFAULT_PREFS,
      ),
    )
  }),

  demoApi.updateNotificationPreferences(async ({ request }) => {
    await demoDelay(150)
    const p = getDemoPersonaFromRequest(request)
    const body: NotificationPreferences = await request.json()
    demoState.notificationPreferences.set(p.userId, body)
    return json(prefsResponse(p.email, body))
  }),

  demoApi.getInbox(async ({ request }) => {
    await demoDelay(120)
    return json({ items: inboxFor(request) })
  }),

  ...(['addProjectFavorite', 'removeProjectFavorite'] as const).map((op) =>
    demoApi[op](async ({ params, request }) => {
      await demoDelay(100)
      const { userId } = getDemoPersonaFromRequest(request)
      const pid = String(params.project_id)
      const list = demoState.favoriteProjects[userId] ?? []
      demoState.favoriteProjects[userId] =
        op === 'addProjectFavorite'
          ? list.includes(pid)
            ? list
            : [...list, pid]
          : list.filter((id) => id !== pid)
      return new HttpResponse(null, { status: 204 })
    }),
  ),
]
