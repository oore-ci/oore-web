// What a person can change about a pipeline.
import type { Pipeline, UpdatePipelineRequest } from '@oore/client/models'
import { deletePipeline, updatePipeline } from '@oore/client/operations'
import { client } from './client'
import { mutateAction, mutateRemoval } from './refresh'

export interface PipelineEdit {
  name: string
  file: string
  workflow: string
  timeoutMinutes: number
}

export function editOf(pipeline: Pipeline): PipelineEdit {
  return {
    name: pipeline.name,
    file: pipeline.config_path,
    workflow: pipeline.workflow ?? '',
    timeoutMinutes: pipeline.timeout_minutes,
  }
}

/** What to send for an edit. */
export function changes(
  pipeline: Pipeline,
  edit: PipelineEdit,
): UpdatePipelineRequest {
  const file = edit.file.trim()
  return {
    name: edit.name.trim(),
    config_path: file,
    config_path_explicit:
      file === pipeline.config_path ? pipeline.config_path_explicit : true,
    workflow: edit.workflow.trim() || null,
    timeout_minutes: edit.timeoutMinutes,
  }
}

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
