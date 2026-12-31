// Saving and deleting a pipeline.
import type { UpdatePipelineRequest } from '@oore/client/models'
import { deletePipeline, updatePipeline } from '@oore/client/operations'
import { client } from './client'
import { mutateAction, mutateRemoval } from './refresh'

export function usePipelineActions(pipelineId: () => string) {
  const path = () => ({ pipeline_id: pipelineId() })
  return {
    remove: mutateRemoval(
      () => deletePipeline({ client: client(), path: path() }),
      'Pipelines',
      'Projects',
    ),
    update: mutateAction(
      (body: UpdatePipelineRequest) =>
        updatePipeline({ client: client(), path: path(), body }),
      'Pipelines',
      'Projects',
    ),
  }
}
