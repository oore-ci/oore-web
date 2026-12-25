import type { ProjectFirebaseApp } from '@oore/client/models'
import * as z from 'zod'
import { demoVersionUse } from '../data/version-use'
import { demoAccountEmail, demoSecretPresent } from '../credentials'
import { demoState } from '../state'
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
  service_account_secret: z.string().trim().min(1),
  android_app_id: appId('android'),
  ios_app_id: appId('ios'),
})

const connected = (id: string) => {
  const saved = demoState.firebase.get(id)
  return json({
    project_id: id,
    connection: saved && {
      ...saved,
      service_account_secret_present: demoSecretPresent(
        saved.service_account_secret,
        id,
      ),
    },
  })
}

export const versionUseHandlers = [
  demoApi.getProjectVersionUse(
    projectRead(200, (_, id) =>
      json(demoVersionUse(id, demoState.firebase.get(id))),
    ),
  ),

  demoApi.getProjectFirebase(projectRead(120, (_, id) => connected(id))),

  demoApi.updateProjectFirebase(
    projectOnly('pipelines:write', 700, async ({ request }, id) => {
      const parsed = await safeParseBody(
        request,
        firebaseSchema,
        'invalid_input',
        'Check the app IDs',
      )
      if ('error' in parsed) return parsed.error
      const { service_account_secret, android_app_id, ios_app_id } = parsed.data
      if (!demoAccountEmail(service_account_secret, id)) {
        return demoError(
          "The service account may not read Crashlytics. Give it the Firebase Crashlytics Viewer role in the app's Firebase project.",
          'firebase_refused',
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
              },
            ]
          : []
      demoState.firebase.set(id, {
        service_account_secret,
        service_account_secret_present: true,
        apps: [...app('android', android_app_id), ...app('ios', ios_app_id)],
        updated_at: nowEpoch(),
      })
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
