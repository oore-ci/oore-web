// Rules of the daemon that the demo's answers repeat, so the demo refuses and
// names things the way a real server does.
import type {
  EnvironmentApprovers,
  RepositoryWorkflowPreview,
} from '@oore/client/models'

export const SIGNING_IDENTITY_NAME = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/

/**
 * The discovered file a pipeline builds from, as the runner picks it: the
 * config path, then a legacy `.oore.yml` when the path is `.oore.yaml`.
 */
export function pipelineRepositoryFile(
  files: Array<RepositoryWorkflowPreview>,
  pipeline: { config_path: string },
): RepositoryWorkflowPreview | undefined {
  const path = pipeline.config_path.trim()
  const candidates = path === '.oore.yaml' ? [path, '.oore.yml'] : [path]
  for (const candidate of candidates) {
    const file = files.find((found) => found.path === candidate)
    if (file) return file
  }
  return undefined
}

/**
 * Google Play only accepts a staged rollout (a fraction of users) on
 * production and open testing; internal, closed and custom tracks release to
 * everyone at once, and the daemon refuses a staged policy for them.
 */
export function playTrackStagesRollouts(track: string): boolean {
  return ['production', 'open', 'beta'].includes(track.trim())
}

export function approversSummary(
  approvers: EnvironmentApprovers | undefined,
): string {
  const emails = (approvers?.users ?? []).map((user) => user.email)
  const role =
    approvers?.role === 'developer'
      ? 'Developers and maintainers'
      : approvers?.role === 'maintainer' || emails.length === 0
        ? 'Maintainers'
        : undefined
  return [role, ...emails].filter(Boolean).join(', ')
}
