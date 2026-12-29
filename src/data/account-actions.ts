// Saving the signed-in person's own choices.
import type { NotificationPreferences } from '@oore/client/models'
import {
  addProjectFavorite,
  removeProjectFavorite,
  sendWeeklyDigest,
  updateNotificationPreferences,
} from '@oore/client/operations'
import { client } from './client'
import { mutateAction, mutateActionAsked, mutateActionSettled } from './refresh'

export function useAccountActions() {
  const save = mutateActionSettled(
    (body: NotificationPreferences) =>
      updateNotificationPreferences({ client: client(), body }),
    'Users',
  )
  /** The weekly summary as it would come on Monday, sent now. */
  const sendDigest = mutateAction<void, unknown>(() =>
    sendWeeklyDigest({ client: client() }),
  )
  /** Following an app: its releases reach this person. */
  const follow = mutateActionAsked(
    ({ id, on }: { id: string; on: boolean }) => {
      const asked = { client: client(), path: { project_id: id } }
      return on ? addProjectFavorite(asked) : removeProjectFavorite(asked)
    },
    'getProject',
    'listProjects',
  )
  return { save, sendDigest, follow }
}
