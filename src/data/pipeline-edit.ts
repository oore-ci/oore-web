// What a person can change about a pipeline.
import type { Pipeline, UpdatePipelineRequest } from '@oore/client/models'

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

/** What to send for an edit: only what it changes. */
export function changes(
  was: PipelineEdit,
  now: PipelineEdit,
): UpdatePipelineRequest {
  const body: UpdatePipelineRequest = {}
  if (now.name !== was.name) body.name = now.name.trim()
  if (now.file !== was.file) body.config_path = now.file.trim()
  if (now.workflow !== was.workflow) body.workflow = now.workflow.trim() || null
  if (now.timeoutMinutes !== was.timeoutMinutes)
    body.timeout_minutes = now.timeoutMinutes
  return body
}
