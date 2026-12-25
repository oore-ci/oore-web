// Connecting an app to its Firebase project.
import type { UpdateProjectFirebaseRequest } from '@oore/client/models'
import {
  deleteProjectFirebase,
  updateProjectFirebase,
} from '@oore/client/operations'
import { getProjectFirebaseOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { optional } from './cache'
import { client } from './client'
import { mutateAction } from './refresh'

export function useFirebase(projectId: () => string) {
  const path = () => ({ project_id: projectId() })
  return {
    asked: useQuery(() =>
      optional(getProjectFirebaseOptions({ client: client(), path: path() })),
    ),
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
