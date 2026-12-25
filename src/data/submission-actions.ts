// Choosing, moving and dropping the time an App Store version is submitted.
import { cancelSubmission, scheduleSubmission } from '@oore/client/operations'
import { client } from './client'
import { mutateAction } from './refresh'

export function useSubmissionActions() {
  const schedule = mutateAction(
    (sent: { id: string; at: number }) =>
      scheduleSubmission({
        client: client(),
        path: { release_id: sent.id },
        body: { submit_at: sent.at },
      }),
    'Releases',
    'Inbox',
  )
  const cancel = mutateAction(
    (id: string) =>
      cancelSubmission({ client: client(), path: { release_id: id } }),
    'Releases',
    'Inbox',
  )
  return { schedule, cancel }
}
