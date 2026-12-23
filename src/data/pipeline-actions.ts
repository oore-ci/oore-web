// What a person can change about a pipeline.
import type {
  AppStorePublishConfig,
  GooglePlayPublishConfig,
  Pipeline,
  UpdatePipelineAndroidSigningRequest,
  UpdatePipelineIosSigningRequest,
  UpdatePipelineRequest,
} from '@oore/client/models'
import {
  deletePipeline,
  syncPipelineIosSigning,
  updatePipeline,
  updatePipelineAndroidSigning,
  updatePipelineAppStorePublish,
  updatePipelineGooglePlayPublish,
  updatePipelineIosSigning,
} from '@oore/client/operations'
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
    setAndroid: mutateAction(
      (body: UpdatePipelineAndroidSigningRequest) =>
        updatePipelineAndroidSigning({ client: client(), path: path(), body }),
      'Pipeline Signing',
      'Projects',
    ),
    setAppStore: mutateAction(
      (body: AppStorePublishConfig) =>
        updatePipelineAppStorePublish({ client: client(), path: path(), body }),
      'Pipelines',
      'Pipeline Publishing',
    ),
    setIos: mutateAction(
      async (body: UpdatePipelineIosSigningRequest) => {
        const api = client()
        const saved = await updatePipelineIosSigning({
          client: api,
          path: path(),
          body,
        })
        // Signing Oore manages needs its certificate and profiles from App
        // Store Connect before a build, and Apple's refusal belongs here.
        if (body.enabled && body.mode === 'api') {
          await syncPipelineIosSigning({ client: api, path: path() })
        }
        return saved
      },
      'Pipeline Signing',
      'Projects',
    ),
    setPlay: mutateAction(
      (body: GooglePlayPublishConfig) =>
        updatePipelineGooglePlayPublish({
          client: client(),
          path: path(),
          body,
        }),
      'Pipelines',
      'Pipeline Publishing',
    ),
    update: mutateAction(
      (body: UpdatePipelineRequest) =>
        updatePipeline({ client: client(), path: path(), body }),
      'Pipelines',
      'Projects',
    ),
  }
}
