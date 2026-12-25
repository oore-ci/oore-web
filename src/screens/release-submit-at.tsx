// When an App Store version goes to review: picking the time, or another one.
import type { Release } from '@oore/client/models'
import { createMemo, createSignal, Show } from 'solid-js'
import { refusal } from '../data/refusal'
import { nameOf } from '../data/releases'
import { opensAt, timeError } from '../data/submission'
import { useSubmissionActions } from '../data/submission-actions'
import { dayTime, fromField, nowSeconds, zoneName } from '../data/time'
import { Field, Sheet, useOverlays } from '../kit'

export default function SubmitAtSheet(props: {
  /** Absent while no time is being picked. */
  release: Release | undefined
  onClose: () => void
}) {
  const overlays = useOverlays()
  const { schedule } = useSubmissionActions()
  // The words stay while the sheet slides away.
  const release = createMemo<Release | undefined>(
    (last) => props.release ?? last,
  )
  /** Read once as it opens: the clock moving on does not undo what is typed. */
  const [typed, setTyped] = createSignal(() => {
    const now = release()
    return now ? opensAt(now) : ''
  })
  const [tried, setTried] = createSignal(() => {
    release()
    return false
  })
  const wrong = () => timeError(typed(), nowSeconds())
  const save = async () => {
    setTried(true)
    const now = release()
    const at = fromField(typed())
    if (!now || at === undefined || wrong()) return
    try {
      await schedule.mutate({ id: now.id, at })
      props.onClose()
      overlays.notify(`${nameOf(now)} goes to App Review ${dayTime(at)}`)
    } catch {
      // The sheet stays open and says why.
    }
  }
  return (
    <Show when={release()}>
      {(now) => (
        <Sheet
          open={props.release !== undefined}
          title={`Submit ${nameOf(now())} later`}
          verb="Schedule"
          pending={schedule.isPending}
          error={
            schedule.isError
              ? refusal(schedule.error, 'Could not schedule it')
              : undefined
          }
          onClose={() => {
            schedule.reset()
            props.onClose()
          }}
          onDone={() => void save()}
        >
          <Field
            kind="time"
            label={`Submit at (${zoneName(fromField(typed()) ?? nowSeconds())})`}
            value={typed()}
            error={tried() ? wrong() : undefined}
            onChange={setTyped}
          />
        </Sheet>
      )}
    </Show>
  )
}
