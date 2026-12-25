// What can be done to a release, wherever it is drawn: the actions the
// daemon allows now, each asking before it acts, and the way to the store's
// console where only that helps.
import type { Release, ReleaseAction } from '@oore/client/models'
import { createMemo, createSignal, flush, lazy, Loading, Show } from 'solid-js'
import { useReleaseAction } from '../data/release-actions'
import {
  doneSays,
  failedSays,
  heldBack,
  offered,
  pageOffers,
  questionOf,
  rowOffers,
  verbOf,
  type Offer,
} from '../data/release-decisions'
import { useNarrow } from '../data/narrow'
import { useFreezes } from '../data/promotion-actions'
import { nameOf } from '../data/releases'
import { submitsAt } from '../data/submission'
import { useSubmissionActions } from '../data/submission-actions'
import { useOverlays, type Act, type MenuItem } from '../kit'
import { useActionRunner } from './screen-helpers'

const Raise = lazy(() => import('./release-raise'))
const SubmitAt = lazy(() => import('./release-submit-at'))

export function useReleaseActs() {
  const overlays = useOverlays()
  const runner = useActionRunner()
  const freeze = useFreezes()
  const narrow = useNarrow()
  const send = useReleaseAction()
  /** The releases that are being changed; the others keep their buttons. */
  const [sending, setSending] = createSignal<ReadonlyArray<string>>([])
  const [raising, setRaising] = createSignal<Release>()
  /** The sheet stays once it was opened, so that it can slide away. */
  const asked = createMemo((was) => Boolean(was) || raising() !== undefined)

  const submission = useSubmissionActions()
  const [timing, setTiming] = createSignal<Release>()
  const timed = createMemo((was) => Boolean(was) || timing() !== undefined)
  /** Choosing, moving and dropping the time it goes to App Review. */
  const times = (release: Release): Array<MenuItem> => {
    if (!release.can_schedule_submission) return []
    const waits = submitsAt(release) !== undefined
    return [
      {
        title: waits ? 'Change submission time' : 'Submit at a set time',
        onAct: () => {
          setTiming(() => release)
        },
      },
      ...(waits
        ? [
            {
              title: 'Cancel submission',
              onAct: () =>
                void runner.run(() => submission.cancel.mutate(release.id), {
                  done: `${nameOf(release)} no longer goes to App Review by itself`,
                  failed: 'Could not cancel the submission',
                }),
            },
          ]
        : []),
    ]
  }

  // The change is over once the lists were read again, so the button waits
  // until the row beside it says the new state.
  const tell = async (release: Release, action: ReleaseAction) => {
    setSending((ids) => [...ids, release.id])
    // Drawn before the request starts: it holds what is written after it.
    flush()
    try {
      return await send.mutate({ id: release.id, action })
    } finally {
      setSending((ids) => ids.filter((id) => id !== release.id))
    }
  }
  const choose = async (release: Release, offer: Offer) => {
    if (offer === 'open_store') {
      window.open(release.console_url ?? '', '_blank', 'noopener')
      return
    }
    const held = heldBack(offer, freeze(release.project_id))
    if (held) {
      overlays.notify(held)
      return
    }
    if (offer === 'raise') {
      setRaising(() => release)
      return
    }
    const messages = {
      done: doneSays(release, offer),
      failed: failedSays(release, offer),
    }
    const work = () => tell(release, offer)
    const question = questionOf(release, offer)
    await (question
      ? runner.confirmAndRun(question, work, messages)
      : runner.run(work, messages))
  }
  const act = (release: Release, offer: Offer): Act => ({
    verb: verbOf(release, offer),
    plain: offer === 'halt',
    pending: offer !== 'open_store' && sending().includes(release.id),
    onAct: () => void choose(release, offer),
  })
  const items = (
    release: Release,
    offers: ReadonlyArray<Offer>,
  ): Array<MenuItem> =>
    offers.map((offer) => ({
      title: verbOf(release, offer),
      onAct: () => void choose(release, offer),
    }))

  return {
    /** Whether a freeze holds its schedule. */
    frozen: (release: Release): boolean =>
      freeze(release.project_id) !== undefined,
    /** Whether its button opens the store, which then need not be said. */
    opens: (release: Release): boolean =>
      offered(release).lead === 'open_store',
    /** The one that moves it on. */
    lead: (release: Release): Act | undefined => {
      const { lead } = offered(release)
      return lead ? act(release, lead) : undefined
    },
    /** What stands beside it: what stops it, or the second choice. */
    beside: (release: Release): Act | undefined => {
      const { beside } = pageOffers(release, narrow())
      return beside ? act(release, beside) : undefined
    },
    /** Everything else the daemon allows. */
    rest: (release: Release): Array<MenuItem> => [
      ...items(release, pageOffers(release, narrow()).rest),
      ...times(release),
    ],
    /** At most two buttons, for a row, and what is left for its menu. */
    row: (release: Release) => {
      const { buttons, rest } = rowOffers(release, narrow())
      return {
        buttons: buttons.map((offer) => act(release, offer)),
        rest: [...items(release, rest), ...times(release)],
      }
    },
    /** Everything at once, for a table's menu. */
    menu: (release: Release): Array<MenuItem> => {
      const { lead, beside, rest } = offered(release)
      return [
        ...items(
          release,
          [lead, beside, ...rest].filter((offer) => offer !== undefined),
        ),
        ...times(release),
      ]
    },
    Sheet: () => (
      <>
        <Show when={asked()}>
          <Loading>
            <Raise release={raising()} onClose={() => setRaising(undefined)} />
          </Loading>
        </Show>
        <Show when={timed()}>
          <Loading>
            <SubmitAt release={timing()} onClose={() => setTiming(undefined)} />
          </Loading>
        </Show>
      </>
    ),
  }
}
