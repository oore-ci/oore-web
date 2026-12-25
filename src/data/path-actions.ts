// Changing the path an app's builds take.
import type { UpdateProjectEnvironmentRequest } from '@oore/client/models'
import {
  createProjectEnvironment,
  deleteProjectEnvironment,
  updateProjectEnvironment,
} from '@oore/client/operations'
import { client } from './client'
import { goesToReview, keyOf, policy, trackOf, type StepEdit } from './path'
import { mutateAction } from './refresh'

export function usePathActions(projectId: () => string) {
  const at = (environmentId: string) => ({
    client: client(),
    path: { project_id: projectId(), environment_id: environmentId },
  })
  const change = (id: string, body: UpdateProjectEnvironmentRequest) =>
    updateProjectEnvironment({ ...at(id), body })
  return {
    save: mutateAction(
      (sent: { edit: StepEdit; taken: ReadonlyArray<string> }) => {
        const { edit } = sent
        const body = {
          name: edit.name.trim(),
          track: trackOf(edit),
          approval_required: edit.approval,
          rollout_policy: policy(edit),
          submit_for_review: goesToReview(edit),
        }
        return edit.id
          ? change(edit.id, body)
          : createProjectEnvironment({
              client: client(),
              path: { project_id: projectId() },
              body: {
                ...body,
                store: edit.store,
                key: keyOf(edit.name, sent.taken),
              },
            })
      },
      'Environments',
    ),
    move: mutateAction(
      (sent: { id: string; position: number }) =>
        change(sent.id, { position: sent.position }),
      'Environments',
    ),
    remove: mutateAction(
      (id: string) => deleteProjectEnvironment(at(id)),
      'Environments',
    ),
  }
}
