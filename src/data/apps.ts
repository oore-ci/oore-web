// An app as a list shows it: the project, how its last build ended and when,
// and how many of them succeed.
import type {
  Build,
  BuildStatus,
  Project,
  ProjectBuildInsights,
  UpdateProjectRequest,
} from '@oore/client/models'
import { platformName } from './pipelines'
import { joinMeta } from './words'

export interface AppEdit {
  name: string
  description: string
  branch: string
  adds: boolean
}

export const appEdit = (project: Project): AppEdit => ({
  name: project.name,
  description: project.description ?? '',
  branch: project.default_branch ?? '',
  adds: project.auto_add_pipelines,
})

/**
 * What is sent for it. Empty clears an answer and leaving it out keeps it.
 * An older daemon stores the empty one, and then no longer falls back to the
 * branch of the repository, so it is sent only where there was something.
 */
export function appBody(was: AppEdit, now: AppEdit): UpdateProjectRequest {
  const changed = (key: 'name' | 'branch' | 'description') =>
    now[key].trim() === was[key] ? undefined : now[key].trim()
  return {
    name: changed('name'),
    description: changed('description'),
    default_branch: changed('branch'),
    auto_add_pipelines: now.adds === was.adds ? undefined : now.adds,
  }
}

export interface AppLine {
  project: Project
  /** Its newest finished build. Absent where it has none that is known. */
  last: { status: BuildStatus; at: number } | undefined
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

/** "Live 2.5.0 · Android, iOS · acme/shop": what is worth most comes first. */
export const aboutApp = (project: Project): string =>
  joinMeta(
    project.live_version && `Live ${project.live_version}`,
    project.platforms.map(platformName).join(', '),
    project.repository_full_name,
  )

/**
 * Apps with the followed ones first, then the one built last. A newer daemon
 * says how each one's last build ended. An older one has a summary that names
 * only the busiest apps, so `builds` speaks for the others.
 */
export function appLines(
  projects: ReadonlyArray<Project>,
  ended: ReadonlyArray<ProjectBuildInsights>,
  builds: ReadonlyArray<Build> = [],
): Array<AppLine> {
  const known = new Map(ended.map((app) => [app.project_id, app]))
  const newest = new Map<string, NonNullable<AppLine['last']>>()
  for (const { finished_at: at, project_id: id, status } of builds) {
    if (at && at > (newest.get(id)?.at ?? 0)) newest.set(id, { status, at })
  }
  return projects
    .toSorted(
      (a, b) =>
        Number(b.is_favorite) - Number(a.is_favorite) || byLastBuild(a, b),
    )
    .map((project) => {
      const its = known.get(project.id)
      const seen = newest.get(project.id)
      const { last_build_status: status, last_build_finished_at: at } = project
      const told = status && at ? { status, at } : undefined
      const last = its && { status: its.last_status, at: its.last_finished_at }
      return {
        project,
        last: told ?? (seen && seen.at > (last?.at ?? 0) ? seen : last),
        passed: its?.totals.success_rate ?? undefined,
      }
    })
}
