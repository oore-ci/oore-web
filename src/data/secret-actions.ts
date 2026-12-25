// Secrets of the whole organization, of an app or of one pipeline: stored,
// replaced and deleted, never shown.
import {
  createInstanceSecret,
  createPipelineSecret,
  createProjectSecret,
  deleteInstanceSecret,
  deletePipelineSecret,
  deleteProjectSecret,
  rotateInstanceSecret,
  rotatePipelineSecret,
  rotateProjectSecret,
} from '@oore/client/operations'
import { client } from './client'
import type { SecretScope } from './credentials'
import { mutateAction } from './refresh'

interface Sent {
  scope: SecretScope
  name: string
  value: string
}

export async function addSecret({ scope, ...body }: Sent): Promise<void> {
  if (scope === 'instance') {
    await createInstanceSecret({ client: client(), body })
  } else if ('projectId' in scope) {
    await createProjectSecret({
      client: client(),
      path: { project_id: scope.projectId },
      body,
    })
  } else {
    await createPipelineSecret({
      client: client(),
      path: { pipeline_id: scope.pipelineId },
      body,
    })
  }
}

export async function replaceSecret(sent: Sent): Promise<void> {
  const { name, scope } = sent
  const body = { value: sent.value }
  if (scope === 'instance') {
    await rotateInstanceSecret({ client: client(), path: { name }, body })
  } else if ('projectId' in scope) {
    await rotateProjectSecret({
      client: client(),
      path: { project_id: scope.projectId, name },
      body,
    })
  } else {
    await rotatePipelineSecret({
      client: client(),
      path: { pipeline_id: scope.pipelineId, name },
      body,
    })
  }
}

/** With `force` also when a store or Firebase still reads it. */
export async function deleteSecret(
  scope: SecretScope,
  name: string,
  force: boolean,
): Promise<void> {
  const query = { force }
  if (scope === 'instance') {
    await deleteInstanceSecret({ client: client(), path: { name }, query })
  } else if ('projectId' in scope) {
    await deleteProjectSecret({
      client: client(),
      path: { project_id: scope.projectId, name },
      query,
    })
  } else {
    await deletePipelineSecret({
      client: client(),
      path: { pipeline_id: scope.pipelineId, name },
      query,
    })
  }
}

export function useSecrets() {
  return {
    add: mutateAction(addSecret, 'Secrets'),
    replace: mutateAction(replaceSecret, 'Secrets'),
  }
}
