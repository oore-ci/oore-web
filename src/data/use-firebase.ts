// Connecting an app to its Firebase project.
import type { UpdateProjectFirebaseRequest } from '@oore/client/models'
import {
  deleteProjectFirebase,
  updateProjectFirebase,
} from '@oore/client/operations'
import {
  getProjectFirebaseOptions,
  listProjectFirebaseAppsOptions,
} from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { optional, when } from './cache'
import { client } from './client'
import { pollNow } from './live'
import { mutateAction } from './refresh'
import { isReading } from './store-status'
import { READING_MS } from './use-vitals'

export function useFirebase(projectId: () => string) {
  const path = () => ({ project_id: projectId() })
  return {
    asked: useQuery(() => ({
      ...optional(
        getProjectFirebaseOptions({ client: client(), path: path() }),
      ),
      refetchInterval: ({ state }) =>
        state.data?.connection?.apps.some(isReading)
          ? pollNow(READING_MS)
          : false,
    })),
    save: mutateAction(
      (body: UpdateProjectFirebaseRequest) =>
        updateProjectFirebase({ client: client(), path: path(), body }),
      'App Stores',
      'Secrets',
    ),
    clear: mutateAction<void, unknown>(
      () => deleteProjectFirebase({ client: client(), path: path() }),
      'App Stores',
      'Secrets',
    ),
  }
}

/** The Firebase apps a stored account can see, once one is picked. */
export function useFirebaseApps(
  projectId: () => string,
  credentialId: () => string | undefined,
) {
  return useQuery(() => ({
    ...when(
      optional(
        listProjectFirebaseAppsOptions({
          client: client(),
          path: { project_id: projectId() },
          query: { credential_id: credentialId() ?? '' },
        }),
      ),
      credentialId() !== undefined,
    ),
    staleTime: 60_000,
  }))
}
