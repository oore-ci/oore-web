// Starting a build by hand.
import type { BuildPlatform, Pipeline } from '@oore/client/models'
import { createBuild } from '@oore/client/operations'
import { client } from './client'
import { mutateAction } from './refresh'

export interface Run {
  projectId: string
  pipelineId: string
  branch: string
  /** Left out when the pipeline's file has one workflow or names its own. */
  workflow?: string
  /** The commit to build; the newest of the branch when empty. */
  commit?: string
  /** Fewer platforms than the pipeline builds; all of them when empty. */
  platforms?: Array<BuildPlatform>
  /** Build, sign and ask the stores, and send nothing. */
  rehearsal?: boolean
  /** What testers and the stores read about it. */
  notes?: string
}

/** Pipelines a person can start: the ones switched on, by name. */
export function startable(pipelines: ReadonlyArray<Pipeline>): Array<Pipeline> {
  return pipelines
    .filter((pipeline) => pipeline.enabled)
    .sort((a, b) => a.name.localeCompare(b.name))
}

const COMMIT = /^[0-9a-f]{7,40}$/i

/** What is wrong with a commit as it was typed. */
export function commitError(commit: string): string | undefined {
  return commit.trim() === '' || COMMIT.test(commit.trim())
    ? undefined
    : 'Paste a commit, such as 4f2c9ab'
}

export function useRunBuild() {
  return mutateAction(
    (run: Run) =>
      createBuild({
        client: client(),
        path: { project_id: run.projectId },
        body: {
          pipeline_id: run.pipelineId,
          branch: run.branch.trim() || undefined,
          workflow: run.workflow || undefined,
          commit_sha: run.commit?.trim() || undefined,
          platforms: run.platforms?.length ? run.platforms : undefined,
          rehearsal: run.rehearsal || undefined,
          store_notes: run.notes?.trim() || undefined,
        },
      }),
    'Builds',
    'Projects',
  )
}
