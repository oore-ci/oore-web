// An app as a list shows it: the project, how its last build ended, and
// how many of them succeed.
import type {
  BuildStatus,
  Project,
  ProjectBuildInsights,
} from '@oore/client/models'

export interface AppLine {
  project: Project
  /** How its newest finished build ended. Absent before the first one. */
  status: BuildStatus | undefined
  /** The share of its finished builds that succeeded, 0 to 1. */
  passed: number | undefined
}

function byLastBuild(a: Project, b: Project): number {
  return (b.last_build_at ?? 0) - (a.last_build_at ?? 0)
}

/** Apps to pick from: the ones built lately are the ones people mean. */
export const appChoices = (projects: ReadonlyArray<Project>) =>
  projects
    .toSorted(byLastBuild)
    .map((app) => ({ id: app.id, title: app.name, app: true }))

/** Apps with the pinned ones first, then the one built last. */
export function appLines(
  projects: ReadonlyArray<Project>,
  ended: ReadonlyArray<ProjectBuildInsights>,
): Array<AppLine> {
  const known = new Map(ended.map((app) => [app.project_id, app]))
  return projects
    .toSorted(
      (a, b) =>
        Number(b.is_favorite) - Number(a.is_favorite) || byLastBuild(a, b),
    )
    .map((project) => {
      const its = known.get(project.id)
      return {
        project,
        status: its?.last_status,
        passed: its?.totals.success_rate ?? undefined,
      }
    })
}
