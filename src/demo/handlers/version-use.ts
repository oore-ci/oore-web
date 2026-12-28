import type {
  ListFirebaseAppsResponse,
  ProjectFirebaseApp,
} from '@oore/client/models'
import * as z from 'zod'
import { demoVersionUse } from '../data/version-use'
import { demoAccount, demoAccountEmail } from '../credentials'
import { demoState } from '../state'
import { demoStatus, startDemoRead } from '../store-reads'
import { demoApi } from './api'
import {
  nowEpoch,
  demoError,
  json,
  projectOnly,
  projectRead,
  safeParseBody,
} from './helpers'

const appId = (platform: string) =>
  z
    .string()
    .trim()
    .nullish()
    .refine((v) => !v || new RegExp(`^\\d+:\\d+:${platform}:`).test(v))
const firebaseSchema = z.object({
  service_account_secret: z.string().trim().min(1).nullish(),
  credential_id: z.string().nullish(),
  android_app_id: appId('android'),
  ios_app_id: appId('ios'),
})

const connected = (id: string) => {
  const saved = demoState.firebase.get(id)
  return json({
    project_id: id,
    connection: saved && {
      ...saved,
      ...demoAccount(saved.service_account_secret, id),
      apps: saved.apps.map((app) => ({
        ...app,
        status: demoStatus(
          id,
          app.status.checked_at,
          app.status.problem ?? undefined,
        ),
      })),
    },
  })
}

/** What the account sees: the app's own Firebase apps and a neighbour's. */
function demoFirebaseApps(projectId: string): ListFirebaseAppsResponse {
  const names = demoState.storeVitals
    .filter((app) => app.project_id === projectId)
    .map((app) => app.app_identifier)
  const slug = names[0]?.split('.').at(-1) ?? 'app'
  const pair = (identifier: string, project: string, number: string) => [
    {
      platform: 'android',
      app_id: `1:${number}:android:3f1c0a9be27d5846`,
      identifier,
      firebase_project: project,
    },
    {
      platform: 'ios',
      app_id: `1:${number}:ios:9d0b7e52c1a84f36`,
      identifier,
      firebase_project: project,
    },
  ]
  return {
    apps: [
      ...pair(names[0] ?? `build.oore.demo.${slug}`, `${slug}-prod`, '731904'),
      ...pair('build.oore.demo.playground', 'playground', '118205'),
    ],
  }
}

export const versionUseHandlers = [
  demoApi.getProjectVersionUse(
    projectRead(200, (_, id) =>
      json(demoVersionUse(id, demoState.firebase.get(id))),
    ),
  ),

  demoApi.getProjectFirebase(projectRead(120, (_, id) => connected(id))),

  demoApi.listProjectFirebaseApps(
    projectOnly('pipelines:write', 900, (_, id) => json(demoFirebaseApps(id))),
  ),

  demoApi.updateProjectFirebase(
    projectOnly('pipelines:write', 700, async ({ request }, id) => {
      const parsed = await safeParseBody(
        request,
        firebaseSchema,
        'invalid_input',
        'Check the app IDs',
      )
      if ('error' in parsed) return parsed.error
      const { android_app_id, credential_id, ios_app_id } = parsed.data
      const reference =
        credential_id ?? parsed.data.service_account_secret ?? ''
      if (!demoAccountEmail(reference, id)) {
        return demoError(
          'That is not a Google service account key',
          'invalid_credential',
        )
      }
      const before = demoState.firebase.get(id)?.apps ?? []
      const app = (
        platform: string,
        app_id: string | null | undefined,
      ): Array<ProjectFirebaseApp> =>
        app_id
          ? [
              before.find((each) => each.app_id === app_id) ?? {
                platform,
                app_id,
                status: { reading: false },
              },
            ]
          : []
      demoState.firebase.set(id, {
        service_account_secret: reference,
        service_account_secret_present: true,
        shared: false,
        apps: [...app('android', android_app_id), ...app('ios', ios_app_id)],
        updated_at: nowEpoch(),
      })
      startDemoRead(id)
      return connected(id)
    }),
  ),

  demoApi.deleteProjectFirebase(
    projectOnly('pipelines:write', 200, (_, id) => {
      demoState.firebase.delete(id)
      return connected(id)
    }),
  ),
]
