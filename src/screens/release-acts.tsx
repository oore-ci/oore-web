// What can be done to a release, wherever it is drawn: the actions the
// daemon allows now, each asking before it acts, and the sheet that asks how
// far to raise a rollout.
import type { Release, ReleaseAction } from '@oore/client/models'
import { createSignal } from 'solid-js'
import { useReleaseAction } from '../data/release-actions'
import {
  ACTIONS,
  destination,
  offered,
  percent,
  rolloutError,
  versionLabel,
  type ActionCopy,
} from '../data/releases'
import { Field, Sheet, useOverlays, type Act, type MenuItem } from '../kit'
import { useActionRunner, useSheetDraft } from './screen-helpers'

export function useReleaseActs() {
  const overlays = useOverlays()
  const runner = useActionRunner()
  const send = useReleaseAction()
  /** The release that is being changed; the others keep their buttons. */
  const [sending, setSending] = createSignal<string>()
  const sheet = useSheetDraft<{
    release: Release
    /** The share typed, in percent. */
    share: number
    tried: boolean
  }>(send)

  const tell = async (release: Release, action: ReleaseAction) => {
    setSending(release.id)
    try {
      return await send.mutate({ id: release.id, action })
    } finally {
      setSending(undefined)
    }
  }
  const choose = async (release: Release, action: ReleaseAction) => {
    const copy: ActionCopy = ACTIONS[action]
    if (action === 'raise') {
      sheet.open({
        release,
        share: Math.round(
          (release.next_fraction ?? release.rollout_fraction) * 100,
        ),
        tried: false,
      })
      return
    }
    const messages = {
      done: `${versionLabel(release)} ${copy.done}`,
      failed: `Could not ${copy.verb.toLowerCase()}`,
    }
    const work = () => tell(release, action)
    await (copy.ask
      ? runner.confirmAndRun(
          {
            title: copy.ask.title,
            consequence: copy.ask.consequence(release),
            verb: copy.verb,
          },
          work,
          messages,
        )
      : runner.run(work, messages))
  }
  const act = (release: Release, action: ReleaseAction): Act => ({
    verb:
      action === 'raise' && release.next_fraction
        ? `Raise to ${percent(release.next_fraction)}`
        : ACTIONS[action].verb,
    plain: action === 'halt',
    pending: sending() === release.id,
    onAct: () => void choose(release, action),
  })
  const wrongShare = () => {
    const draft = sheet.draft()
    return rolloutError(
      draft?.share ?? Number.NaN,
      draft?.release.rollout_fraction ?? 0,
    )
  }
  const raise = async () => {
    sheet.patch({ tried: true })
    const draft = sheet.draft()
    if (!draft || wrongShare()) return
    await sheet.submit(
      () =>
        send.mutate({
          id: draft.release.id,
          action: 'raise',
          fraction: draft.share / 100,
        }),
      () =>
        overlays.notify(
          `${versionLabel(draft.release)} goes to ${draft.share}% of users`,
        ),
    )
  }
  const title = () => {
    const release = sheet.draft()?.release
    return release
      ? `Raise ${release.project_name ?? ''} ${versionLabel(release)}`
      : 'Raise rollout'
  }

  return {
    /** The one that moves it on. */
    lead: (release: Release): Act | undefined => {
      const { lead } = offered(release)
      return lead ? act(release, lead) : undefined
    },
    /** What stops it, beside what moves it on. */
    stop: (release: Release): Act | undefined => {
      const { stop } = offered(release)
      return stop ? act(release, stop) : undefined
    },
    /** The two that belong beside a crash rate: stop it, or let it go on. */
    pair: (release: Release): Array<Act> =>
      (['halt', 'resume', 'raise'] as const).flatMap((action) =>
        release.allowed_actions.includes(action) ? [act(release, action)] : [],
      ),
    /** Everything else the daemon allows. */
    rest: (release: Release): Array<MenuItem> =>
      offered(release).rest.map((action) => ({
        title: ACTIONS[action].verb,
        onAct: () => void choose(release, action),
      })),
    Sheet: () => (
      <Sheet
        open={sheet.isOpen()}
        title={title()}
        verb="Raise"
        pending={send.isPending}
        error={sheet.error(send, 'Could not update')}
        onClose={sheet.close}
        onDone={() => void raise()}
      >
        <Field
          kind="number"
          label={
            sheet.draft()
              ? `Share on ${destination(sheet.draft()?.release ?? { store: 'google_play', track: 'production' })}`
              : 'Share'
          }
          unit="%"
          value={sheet.draft()?.share ?? 0}
          error={sheet.draft()?.tried ? wrongShare() : undefined}
          onChange={sheet.field('share')}
        />
      </Sheet>
    ),
  }
}
