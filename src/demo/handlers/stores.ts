import * as z from 'zod'
import type {
  AppStoreConnectionTestResponse,
  GooglePlayCredentialsTestResponse,
  ProjectStoreOverride,
  ProjectStoresResponse,
  StoreProblem,
  StoreReadStatus,
} from '@oore/client/models'
import {
  demoState,
  type DemoAppStoreConnection,
  type DemoPlayConnection,
} from '../state'
import { PIPELINE_IDS } from '../seed'
import { demoApi } from './api'
import {
  demoError,
  json,
  nowEpoch,
  pipelineProjectId,
  projectOnly,
  projectRead,
  safeParseBody,
} from './helpers'
import { demoAccount, demoAccountEmail } from '../credentials'
import { DEMO_NO_ACCESS, demoStatus, startDemoRead } from '../store-reads'
import { demoSharedKeySummary } from './store-credentials'

const NOT_INVITED = 'build.oore.demo.payments'

export const demoAppPlaySecret = (pipelineId: string) => {
  const pid = pipelineProjectId(pipelineId)
  return pid
    ? demoState.playConnections.get(pid)?.service_account_secret
    : undefined
}

export const demoAppHasAppStoreKey = (pipelineId: string) => {
  const pid = pipelineProjectId(pipelineId)
  return !!pid && demoState.appStoreConnections.has(pid)
}

/** The newer of the connection's own check and the read of its numbers. */
function statusFrom(
  projectId: string,
  store: 'app_store' | 'google_play',
  check: { checked_at: number; message: string; ok: boolean } | undefined,
): StoreReadStatus {
  const read = demoState.storeVitals.find(
    (app) => app.project_id === projectId && app.store === store,
  )
  const refused: StoreProblem | undefined =
    check?.ok === false
      ? { ...DEMO_NO_ACCESS, detail: check.message }
      : undefined
  return demoStatus(
    projectId,
    check?.checked_at ?? read?.refreshed_at,
    read?.problem ?? refused,
  )
}

function storesResponse(projectId: string): ProjectStoresResponse {
  const play = demoState.playConnections.get(projectId)
  const appStore = demoState.appStoreConnections.get(projectId)
  const key = appStore ? demoSharedKeySummary(appStore.key_id) : undefined
  return {
    project_id: projectId,
    google_play: play
      ? {
          ...play,
          ...demoAccount(play.service_account_secret, projectId),
          status: statusFrom(projectId, 'google_play', play.last_check),
        }
      : null,
    app_store:
      appStore && key
        ? {
            key,
            bundle_id: appStore.bundle_id,
            last_check: appStore.last_check,
            status: statusFrom(projectId, 'app_store', appStore.last_check),
            updated_at: appStore.updated_at,
          }
        : null,
    overrides: demoState.pipelines
      .filter(
        (pipeline) =>
          pipeline.project_id === projectId &&
          pipeline.id === PIPELINE_IDS.shopIos,
      )
      .map((pipeline): ProjectStoreOverride => ({
        pipeline_id: pipeline.id,
        pipeline_name: pipeline.name,
        store: 'app_store',
        detail: 'Uses the key in its iOS signing',
      })),
    uploads: demoState.pipelines.flatMap((pipeline) => {
      const config = demoState.playConfigs.get(pipeline.id)?.config
      return pipeline.project_id === projectId &&
        config &&
        !config.service_account_secret
        ? [
            {
              pipeline_id: pipeline.id,
              pipeline_name: pipeline.name,
              store: 'google_play' as const,
              enabled: config.enabled ?? true,
            },
          ]
        : []
    }),
  }
}

const PACKAGE = /^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/
const BUNDLE = /^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/

/** What Play Console copies, or the bare name, as the daemon takes it. */
const BUCKET = /^(?:gs:\/\/)?(pubsite_prod_(?:rev_)?\d{1,40})(?:\/.*)?$/

const playSchema = z.object({
  reports_bucket: z
    .string()
    .trim()
    .nullish()
    .refine((v) => !v || BUCKET.test(v)),
  service_account_secret: z.string().trim().min(1).nullish(),
  credential_id: z.string().nullish(),
  turn_on_uploads: z.boolean().nullish(),
  package_name: z
    .string()
    .trim()
    .nullish()
    .refine((v) => !v || PACKAGE.test(v)),
})
const appStoreSchema = z.object({
  app_store_connect_key_id: z.string().trim().min(1),
  bundle_id: z
    .string()
    .trim()
    .nullish()
    .refine((v) => !v || BUNDLE.test(v)),
})

/** A connection keeps the ID of the account it picked, else a name. */
const referenceIn = (i: z.infer<typeof playSchema>) =>
  i.credential_id ?? i.service_account_secret ?? ''

const samePlay = (
  s: DemoPlayConnection | undefined,
  i: z.infer<typeof playSchema>,
) =>
  !!s &&
  s.service_account_secret === referenceIn(i) &&
  (s.package_name ?? null) === (i.package_name || null)

const sameAppStore = (
  s: DemoAppStoreConnection | undefined,
  keyId: string,
  bundleId: string | null,
) => !!s && s.key_id === keyId && (s.bundle_id ?? null) === bundleId

function playTest(
  projectId: string,
  body: z.infer<typeof playSchema>,
): GooglePlayCredentialsTestResponse {
  const reference = referenceIn(body)
  const name = demoAccount(reference, projectId).service_account_secret
  const base = {
    service_account_secret: name,
    checked_at: nowEpoch(),
  }
  const email = demoAccountEmail(reference, projectId)
  if (!email) {
    return {
      ...base,
      ok: false,
      message: `${name} does not hold a Google service account JSON key. Store the whole key file downloaded from Google Cloud.`,
    }
  }
  if (!body.package_name) {
    return {
      ...base,
      ok: false,
      message: `Google accepted the key, but Oore does not know which app to check yet. Set the package name, then test again.`,
      service_account_email: email,
    }
  }
  if (body.package_name === NOT_INVITED) {
    return {
      ...base,
      ok: false,
      message: `${email} is not invited for ${NOT_INVITED} in Play Console.`,
      package_name: NOT_INVITED,
      service_account_email: email,
    }
  }
  return {
    ...base,
    ok: true,
    message: `${email} can publish ${body.package_name} on Google Play.`,
    package_name: body.package_name,
    service_account_email: email,
  }
}

const parsePlay = (request: Request) =>
  safeParseBody(
    request,
    playSchema,
    'invalid_input',
    'Check the package name and the reports bucket',
  )

const parseAppStore = (request: Request) =>
  safeParseBody(
    request,
    appStoreSchema,
    'invalid_input',
    'Check the key and bundle ID',
  )

export const storeHandlers = [
  demoApi.getProjectStores(
    projectRead(120, (_, id) => json(storesResponse(id))),
  ),

  demoApi.updateProjectGooglePlayConnection(
    projectOnly('pipelines:write', 200, async ({ request }, id) => {
      const parsed = await parsePlay(request)
      if ('error' in parsed) return parsed.error
      const prev = demoState.playConnections.get(id)
      demoState.playConnections.set(id, {
        service_account_secret: referenceIn(parsed.data),
        package_name: parsed.data.package_name || null,
        reports_bucket:
          parsed.data.reports_bucket == null
            ? prev?.reports_bucket
            : BUCKET.exec(parsed.data.reports_bucket)?.[1],
        last_check: samePlay(prev, parsed.data) ? prev?.last_check : undefined,
        updated_at: nowEpoch(),
      })
      if (parsed.data.turn_on_uploads) {
        for (const pipeline of demoState.pipelines) {
          const saved = demoState.playConfigs.get(pipeline.id)
          if (saved && pipeline.project_id === id) saved.config.enabled = true
        }
      }
      startDemoRead(id)
      return json(storesResponse(id))
    }),
  ),

  demoApi.deleteProjectGooglePlayConnection(
    projectOnly('pipelines:write', 200, (_, id) => {
      demoState.playConnections.delete(id)
      return json(storesResponse(id))
    }),
  ),

  demoApi.testProjectGooglePlayConnection(
    projectOnly('pipelines:write', 700, async ({ request }, id) => {
      const parsed = await parsePlay(request)
      if ('error' in parsed) return parsed.error
      const result = playTest(id, parsed.data)
      const saved = demoState.playConnections.get(id)
      if (samePlay(saved, parsed.data) && saved) saved.last_check = result
      return json(result)
    }),
  ),

  demoApi.updateProjectAppStoreConnection(
    projectOnly('pipelines:write', 200, async ({ request }, id) => {
      const parsed = await parseAppStore(request)
      if ('error' in parsed) return parsed.error
      const keyId = parsed.data.app_store_connect_key_id
      if (!demoSharedKeySummary(keyId)) {
        return demoError(
          'The selected App Store Connect key no longer exists',
          'invalid_api_key',
        )
      }
      const bundle = parsed.data.bundle_id || null
      const prev = demoState.appStoreConnections.get(id)
      demoState.appStoreConnections.set(id, {
        key_id: keyId,
        bundle_id: bundle,
        last_check: sameAppStore(prev, keyId, bundle)
          ? prev?.last_check
          : undefined,
        updated_at: nowEpoch(),
      })
      startDemoRead(id)
      return json(storesResponse(id))
    }),
  ),

  demoApi.deleteProjectAppStoreConnection(
    projectOnly('pipelines:write', 200, (_, id) => {
      demoState.appStoreConnections.delete(id)
      return json(storesResponse(id))
    }),
  ),

  demoApi.testProjectAppStoreConnection(
    projectOnly('pipelines:write', 700, async ({ request }, id) => {
      const parsed = await parseAppStore(request)
      if ('error' in parsed) return parsed.error
      const keyId = parsed.data.app_store_connect_key_id
      const key = demoSharedKeySummary(keyId)
      const bundle = parsed.data.bundle_id || null
      const result: AppStoreConnectionTestResponse = {
        ok: !!key && !!bundle,
        message: !key
          ? 'The selected App Store Connect key no longer exists.'
          : bundle
            ? `Key ${key.key_id} can reach ${bundle} in App Store Connect.`
            : 'Oore does not know which app to check yet. Set the bundle ID, then test again.',
        bundle_id: bundle,
        checked_at: nowEpoch(),
      }
      const saved = demoState.appStoreConnections.get(id)
      if (sameAppStore(saved, keyId, bundle) && saved) saved.last_check = result
      return json(result)
    }),
  ),
]
