// What a person can change about an app: its name and branch, its stores
// and who is in it.
import type {
  ProjectRole,
  RepositoryConfigFilesResponse,
  UpdateProjectAppStoreConnectionRequest,
  UpdateProjectGooglePlayConnectionRequest,
  UpdateProjectRequest,
} from '@oore/client/models'
import {
  addProjectFavorite,
  addProjectMember,
  deleteProject,
  deleteProjectAppStoreConnection,
  deleteProjectGooglePlayConnection,
  removeProjectFavorite,
  refreshRepositoryConfigFiles,
  removeProjectMember,
  testProjectAppStoreConnection,
  testProjectGooglePlayConnection,
  updateProject,
  updateProjectAppStoreConnection,
  updateProjectGooglePlayConnection,
  updateProjectMember,
} from '@oore/client/operations'
import { client } from './client'
import { mutateAction, mutateActionAsked, mutateActionSettled } from './refresh'

export const APP_ROLES: Array<{ id: ProjectRole; title: string }> = [
  { id: 'maintainer', title: 'Maintainer' },
  { id: 'developer', title: 'Developer' },
  { id: 'viewer', title: 'Viewer' },
]

/** The roles a person can hold in an app. QA accounts only ever view. */
export function rolesFor(instanceRole: string | undefined) {
  return instanceRole === 'qa_viewer'
    ? APP_ROLES.filter((each) => each.id === 'viewer')
    : APP_ROLES
}

export function roleTitle(role: ProjectRole): string {
  return APP_ROLES.find((each) => each.id === role)?.title ?? role
}

export function useAppActions(projectId: () => string) {
  const path = () => ({ project_id: projectId() })

  return {
    /** Following is this person's own: it changes what they are told. */
    follow: mutateActionAsked(
      (on: boolean) =>
        on
          ? addProjectFavorite({ client: client(), path: path() })
          : removeProjectFavorite({ client: client(), path: path() }),
      'getProject',
      'listProjects',
    ),
    update: mutateAction(
      (body: UpdateProjectRequest) =>
        updateProject({ client: client(), path: path(), body }),
      'Projects',
    ),
    /** Reads the repository again, which adds pipelines for new files. */
    look: mutateAction<void, RepositoryConfigFilesResponse>(
      () => refreshRepositoryConfigFiles({ client: client(), path: path() }),
      'Projects',
      'Pipelines',
    ),
    remove: mutateAction<void, unknown>(
      () => deleteProject({ client: client(), path: path() }),
      'Projects',
      'Builds',
    ),
    /** One after the other, so a refusal says who it was about. */
    addMembers: mutateActionSettled(
      async (people: Array<{ user_id: string; role: ProjectRole }>) => {
        for (const body of people) {
          await addProjectMember({ client: client(), path: path(), body })
        }
      },
      'Project Members',
      'Users',
    ),
    changeMember: mutateAction(
      (sent: { userId: string; role: ProjectRole }) =>
        updateProjectMember({
          client: client(),
          path: { ...path(), user_id: sent.userId },
          body: { role: sent.role },
        }),
      'Project Members',
      'Users',
    ),
    removeMember: mutateAction(
      (userId: string) =>
        removeProjectMember({
          client: client(),
          path: { ...path(), user_id: userId },
        }),
      'Project Members',
      'Users',
    ),
    setAppStore: mutateAction(
      (body: UpdateProjectAppStoreConnectionRequest) =>
        updateProjectAppStoreConnection({
          client: client(),
          path: path(),
          body,
        }),
      'App Stores',
      'Secrets',
    ),
    clearAppStore: mutateAction<void, unknown>(
      () => deleteProjectAppStoreConnection({ client: client(), path: path() }),
      'App Stores',
      'Secrets',
    ),
    setPlay: mutateAction(
      (body: UpdateProjectGooglePlayConnectionRequest) =>
        updateProjectGooglePlayConnection({
          client: client(),
          path: path(),
          body,
        }),
      'App Stores',
      'Secrets',
    ),
    /** Asks the store whether it takes the key; the app's row keeps the answer. */
    checkAppStore: mutateAction(
      (body: UpdateProjectAppStoreConnectionRequest) =>
        testProjectAppStoreConnection({ client: client(), path: path(), body }),
      'App Stores',
    ),
    checkPlay: mutateAction(
      (body: UpdateProjectGooglePlayConnectionRequest) =>
        testProjectGooglePlayConnection({
          client: client(),
          path: path(),
          body,
        }),
      'App Stores',
    ),
    clearPlay: mutateAction<void, unknown>(
      () =>
        deleteProjectGooglePlayConnection({ client: client(), path: path() }),
      'App Stores',
      'Secrets',
    ),
  }
}
