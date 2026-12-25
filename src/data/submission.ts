// Submitting an App Store version for review at a set time: what may be
// chosen, and how the time is said.
import type { Release } from '@oore/client/models'
import { cancelSubmission, scheduleSubmission } from '@oore/client/operations'
import { client } from './client'
import { mutateAction } from './refresh'
import { dayTime, fromField, HOUR, toField, zoneName } from './time'

/** When its submission goes out, while it still waits. */
export function submitsAt(release: Release): number | undefined {
  const schedule = release.submission_schedule
  return schedule?.status === 'scheduled' ? schedule.submit_at : undefined
}

/** What comes next for a version whose submission has a time. */
export function submissionLine(release: Release): string | undefined {
  const schedule = release.submission_schedule
  if (schedule?.status === 'submitting') return 'Oore is submitting it now'
  const at = submitsAt(release)
  return at === undefined ? undefined : `Goes to App Review ${dayTime(at)}`
}

/** The same as a fact of the release, and why it did not go out if so. */
export function submissionFact(release: Release): string | undefined {
  const schedule = release.submission_schedule
  if (schedule?.status === 'failed') {
    return `Not submitted: ${schedule.error ?? 'Oore could not send it'}`
  }
  const at = submitsAt(release)
  return at === undefined ? undefined : `${dayTime(at)} ${zoneName(at)}`
}

/** What a new schedule starts from: the next full hour, an hour away or more. */
export const firstTime = (now: number): number =>
  Math.ceil((now + HOUR) / HOUR) * HOUR

/** What the sheet holds as it opens: the time it has, or a first one. */
export const opensAt = (release: Release): string =>
  toField(submitsAt(release) ?? firstTime(Math.floor(Date.now() / 1000)))

/** Why a picked time cannot be used. */
export function timeError(value: string, now: number): string | undefined {
  const at = fromField(value)
  if (at === undefined) return 'Pick a day and a time'
  if (at <= now) return 'Pick a time that is still to come'
  return at > now + 365 * 24 * HOUR ? 'Pick a time within a year' : undefined
}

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
