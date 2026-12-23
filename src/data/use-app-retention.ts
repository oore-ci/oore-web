// Asking how long an app keeps its builds, and changing it.
import type { UpdateProjectRetentionOverrideRequest } from '@oore/client/models'
import {
  deleteProjectRetention,
  updateProjectRetention,
} from '@oore/client/operations'
import { getProjectRetentionOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { optional } from './cache'
import { client } from './client'
import { mutateActionAsked } from './refresh'

export function useAppRetention(projectId: () => string) {
  const path = () => ({ project_id: projectId() })
  const asked = useQuery(() =>
    optional(getProjectRetentionOptions({ client: client(), path: path() })),
  )
  const save = mutateActionAsked(
    (body: UpdateProjectRetentionOverrideRequest | undefined) =>
      body
        ? updateProjectRetention({ client: client(), path: path(), body })
        : deleteProjectRetention({ client: client(), path: path() }),
    'getProjectRetention',
  )
  return { asked, save }
}
