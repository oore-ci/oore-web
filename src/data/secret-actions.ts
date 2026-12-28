// Secrets of the whole organization, of an app or of one pipeline: stored and
// replaced, never shown.
import {
  createInstanceSecret,
  createPipelineSecret,
  createProjectSecret,
  rotateInstanceSecret,
  rotatePipelineSecret,
  rotateProjectSecret,
} from '@oore/client/operations'
import type { SecretResponse } from '@oore/client/models'
import { client } from './client'
import type { SecretScope } from './credentials'
import { mutateAction } from './refresh'

interface Sent {
  scope: SecretScope
  name: string
  value: string
}

export async function addSecret({
  scope,
  ...body
}: Sent): Promise<SecretResponse> {
  if (scope === 'instance') {
    return createInstanceSecret({ client: client(), body })
  }
  if ('projectId' in scope) {
    return createProjectSecret({
      client: client(),
      path: { project_id: scope.projectId },
      body,
    })
  }
  return createPipelineSecret({
    client: client(),
    path: { pipeline_id: scope.pipelineId },
    body,
  })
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

export const useSecretAdding = () => mutateAction(addSecret, 'Secrets')
