import type { CrashExplanation, ReleaseStore } from '@oore/client/models'
import { getDemoPersonaFromRequest, getDemoProjectRole } from '../personas'
import {
  demoCrash,
  demoCrashAnswer,
  demoCrashes,
  demoCrashEvent,
} from '../data/crashes'
import { buildsIn } from '../../data/permissions'
import { demoState } from '../state'
import { demoApi } from './api'
import {
  demoError,
  json,
  nowEpoch,
  projectOnly,
  projectRead,
  type DemoCtx,
} from './helpers'

const ANSWER_SECS = 4

const asked = ({ params, request }: DemoCtx) => {
  const search = new URL(request.url).searchParams
  const store: ReleaseStore =
    search.get('store') === 'app_store' ? 'app_store' : 'google_play'
  return {
    store,
    version: search.get('version'),
    nonFatal: search.get('non_fatal') === 'true',
    crashId: String(params.crash_id),
  }
}

const NO_CRASH = () =>
  demoError('Crashlytics has no such crash', 'crash_not_found', 404)

const mayBuild = (request: Request, projectId: string): boolean => {
  const role = getDemoProjectRole(getDemoPersonaFromRequest(request), projectId)
  return role ? buildsIn(role) : false
}

/** A model that is asked answers a few seconds later. */
function settle(
  key: string,
  explanation: CrashExplanation,
  answer: ReturnType<typeof demoCrashAnswer>,
): CrashExplanation {
  if (
    explanation.status !== 'pending' ||
    nowEpoch() - explanation.requested_at < ANSWER_SECS
  ) {
    return explanation
  }
  const settled: CrashExplanation = answer
    ? { ...explanation, ...answer, status: 'ready', finished_at: nowEpoch() }
    : {
        ...explanation,
        status: 'failed',
        finished_at: nowEpoch(),
        error: {
          code: 'ai_provider_error',
          message: 'The demo has no explanation for this crash.',
        },
      }
  demoState.crashExplanations.set(key, settled)
  return settled
}

export const crashHandlers = [
  demoApi.listCrashes(
    projectRead(250, (ctx, id) => {
      const { nonFatal, store, version } = asked(ctx)
      return json({ crashes: demoCrashes(id, store, version, nonFatal) })
    }),
  ),

  demoApi.getCrash(
    projectRead(300, (ctx, id) => {
      const { crashId, store, version } = asked(ctx)
      const crash = demoCrash(id, store, crashId, version)
      return crash ? json(crash) : NO_CRASH()
    }),
  ),

  demoApi.getCrashEvent(
    projectRead(250, (ctx, id) => {
      const { crashId, store } = asked(ctx)
      const event = demoCrashEvent(
        id,
        store,
        crashId,
        String(ctx.params.event_id),
        mayBuild(ctx.request, id),
      )
      return event
        ? json(event)
        : demoError(
            'Google no longer keeps this report of the crash',
            'crash_not_found',
            404,
          )
    }),
  ),

  demoApi.getCrashExplanation(
    projectRead(100, (ctx, id) => {
      const { crashId, store } = asked(ctx)
      const key = `${id} ${store} ${crashId}`
      const explanation = demoState.crashExplanations.get(key)
      return explanation
        ? json(settle(key, explanation, demoCrashAnswer(id, store, crashId)))
        : demoError(
            'Nobody has asked for an explanation of this yet',
            'explanation_not_found',
            404,
          )
    }),
  ),

  demoApi.explainCrash(
    projectOnly('builds:write', 150, (ctx, id) => {
      const { crashId, store } = asked(ctx)
      const { aiSettings } = demoState
      if (!aiSettings.enabled || !aiSettings.explain_crashes) {
        return demoError(
          'AI explanations of crashes are off. The owner can turn them on in Settings > AI and agents.',
          'ai_not_enabled',
          409,
        )
      }
      if (!demoCrash(id, store, crashId, null)) return NO_CRASH()
      const pending: CrashExplanation = {
        crash_id: crashId,
        status: 'pending',
        fix_steps: [],
        relevant_lines: [],
        provider: aiSettings.provider,
        model: aiSettings.model,
        requested_by: getDemoPersonaFromRequest(ctx.request).userId,
        requested_at: nowEpoch(),
      }
      demoState.crashExplanations.set(`${id} ${store} ${crashId}`, pending)
      demoState.aiSettings = {
        ...aiSettings,
        calls_today: aiSettings.calls_today + 1,
      }
      return json(pending, 202)
    }),
  ),
]
