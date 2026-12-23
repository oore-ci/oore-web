// The thing a waiting call points at, asked for beside the call.
import type { ApprovalRequest } from '@oore/client/models'
import {
  getBuildOptions,
  getPipelineOptions,
  getReleaseOptions,
} from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { askedFor, pointsAt } from './approval-subject'
import { optional, when } from './cache'
import { client } from './client'
import { useTracks } from './promotion-actions'

export function useSubject(request: () => ApprovalRequest) {
  const points = () => pointsAt(request())
  const releases = useQuery(() =>
    when(
      optional(
        getReleaseOptions({
          client: client(),
          path: { release_id: points().releaseId },
        }),
      ),
      points().releaseId !== '',
    ),
  )
  const builds = useQuery(() =>
    when(
      optional(
        getBuildOptions({
          client: client(),
          path: { build_id: points().build_id },
        }),
      ),
      points().build_id !== '',
    ),
  )
  const pipelines = useQuery(() =>
    when(
      optional(
        getPipelineOptions({
          client: client(),
          path: { pipeline_id: points().pipeline_id },
        }),
      ),
      points().pipeline_id !== '',
    ),
  )
  const tracks = useTracks(() => request().project_id ?? '')
  const release = () =>
    (releases.isSuccess ? releases.data : undefined)?.release
  const build = () => (builds.isSuccess ? builds.data : undefined)?.build
  const pipeline = () =>
    (pipelines.isSuccess ? pipelines.data : undefined)?.pipeline
  return {
    release,
    build,
    pipeline,
    reason: () => points().reason.trim() || undefined,
    title: () =>
      askedFor(request(), {
        release: release(),
        build: build(),
        pipeline: pipeline()?.name,
        environment: tracks
          .environments()
          .find((each) => each.id === points().environment_id)?.name,
      }),
  }
}
