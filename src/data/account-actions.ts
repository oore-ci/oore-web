// Saving the signed-in person's own choices.
import type { NotificationPreferences } from '@oore/client/models'
import {
  sendWeeklyDigest,
  updateNotificationPreferences,
} from '@oore/client/operations'
import { client } from './client'
import { mutateAction, mutateActionSettled } from './refresh'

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
  return { save, sendDigest }
}
