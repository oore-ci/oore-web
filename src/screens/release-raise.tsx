// How far a rollout goes next, decided with what it did so far in view: the
// share that has it, for how long, and its crash rate against its limit.
import type { Release } from '@oore/client/models'
import { createMemo, createSignal, Show } from 'solid-js'
import { useReleaseAction } from '../data/release-actions'
import {
  afterRaise,
  doneSays,
  failedSays,
  nextShare,
  raiseVerb,
  rolloutError,
  sharesAhead,
} from '../data/release-decisions'
import { refusal } from '../data/refusal'
import { destination, nameOf, percent, standsSince } from '../data/releases'
import { nowSeconds } from '../data/time'
import { Field, Row, Sheet, useOverlays, Views } from '../kit'
import { VersionCrashes } from './release-crashes'

/** The choice that asks for a number of its own. */
const OTHER = 'other'

export default function RaiseSheet(props: {
  /** Absent while nothing is being raised. */
  release: Release | undefined
  onClose: () => void
}) {
  const overlays = useOverlays()
  const send = useReleaseAction()
  // The words stay while the sheet slides away.
  const release = createMemo<Release | undefined>(
    (last) => props.release ?? last,
  )
  const [picked, setPicked] = createSignal(() => {
    const now = release()
    return now ? String(nextShare(now)) : ''
  })
  /** In percent, as it is typed. */
  const [typed, setTyped] = createSignal(() => {
    const now = release()
    return now ? Math.round(nextShare(now) * 100) : 0
  })
  const [tried, setTried] = createSignal(() => {
    release()
    return false
  })
  const other = () => picked() === OTHER
  const share = () => (other() ? typed() / 100 : Number(picked()))
  const wrong = () =>
    other()
      ? rolloutError(typed(), release()?.rollout_fraction ?? 0)
      : undefined

  const raise = async () => {
    setTried(true)
    const now = release()
    if (!now || wrong()) return
    const fraction = share()
    try {
      // Over once the lists were read again: the row behind says the new share.
      await send.mutate({ id: now.id, action: 'raise', fraction })
      props.onClose()
      overlays.notify(doneSays(now, 'raise', fraction))
    } catch {
      // The sheet stays open and says why.
    }
  }
  const error = () => {
    const now = release()
    return send.isError && now
      ? refusal(send.error, failedSays(now, 'raise'))
      : undefined
  }

  return (
    <Show when={release()}>
      {(now) => (
        <Sheet
          open={props.release !== undefined}
          title={`Raise ${nameOf(now())}`}
          verb={wrong() ? 'Raise' : raiseVerb(share())}
          pending={send.isPending}
          error={error()}
          onClose={() => {
            send.reset()
            props.onClose()
          }}
          onDone={() => void raise()}
        >
          <Row
            title="Now"
            meta={destination(now())}
            end={{ text: standsSince(now(), nowSeconds()) ?? '' }}
          />
          <VersionCrashes release={now()} />
          <Row title="Raise to">
            <Views
              label="Raise to"
              value={picked()}
              options={[
                ...sharesAhead(now()).map((each) => ({
                  id: String(each),
                  title: percent(each),
                })),
                { id: OTHER, title: 'Other' },
              ]}
              onChange={setPicked}
            />
          </Row>
          <Show when={other()}>
            <Field
              kind="number"
              label="Share"
              unit="%"
              value={typed()}
              error={tried() ? wrong() : undefined}
              onChange={setTyped}
            />
          </Show>
          <Show when={!wrong()}>
            <Row wrap title={afterRaise(now(), share())} />
          </Show>
        </Sheet>
      )}
    </Show>
  )
}
