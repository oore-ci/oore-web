// Holding releases back, of one app or of all: the line that says they are held,
// and the button that freezes and lifts.
import { Show } from 'solid-js'
import { usePeople } from '../data/people'
import { seesEveryApp } from '../data/permissions'
import { useFreeze, useFreezeActions } from '../data/promotion-actions'
import { freezeLine, mayLift } from '../data/promotions'
import { session } from '../data/session'
import { nowSeconds } from '../data/time'
import { Field, Sheet, useOverlays, type Act } from '../kit'
import { useActionRunner, useSheetDraft } from './screen-helpers'

export function useReleaseFreeze(
  /** The app, or nothing for the freeze on all of them. */
  projectId: () => string | undefined,
  manages: () => boolean,
) {
  const overlays = useOverlays()
  const run = useActionRunner()
  const held = useFreeze(() => projectId() ?? '')
  const people = usePeople()
  const actions = useFreezeActions()
  const everyApp = () => seesEveryApp(session().role)
  const sheet = useSheetDraft<{ reason: string; every: boolean }>(
    actions.freeze,
  )

  const start = () =>
    sheet.open({ reason: '', every: projectId() === undefined })
  const freeze = async () => {
    const draft = sheet.draft()
    if (!draft) return
    if (!draft.reason.trim()) return sheet.refuse('reason', 'Enter a reason')
    await sheet.submit(
      () =>
        actions.freeze.mutate({
          projectId: draft.every ? undefined : projectId(),
          reason: draft.reason.trim(),
        }),
      () =>
        overlays.notify(
          draft.every ? 'All releases are frozen' : 'Releases are frozen',
        ),
    )
  }
  const lift = (freezeId: string) =>
    run.run(() => actions.lift.mutate(freezeId), {
      done: 'Freeze lifted',
      failed: 'Could not lift the freeze',
    })

  return {
    /** The page's line while releases are held. */
    state: () => {
      const freeze = held()
      return freeze
        ? {
            is: 'need' as const,
            ...freezeLine(freeze, nowSeconds(), people.named),
          }
        : undefined
    },
    /** Beside the versions it holds. */
    act: (): Act | undefined => {
      const freeze = held()
      if (!freeze) {
        return manages()
          ? {
              verb: projectId() ? 'Freeze releases' : 'Freeze all',
              onAct: start,
            }
          : undefined
      }
      return mayLift(freeze, { manages: manages(), everyApp: everyApp() })
        ? {
            verb: 'Lift freeze',
            pending: actions.lift.isPending,
            onAct: () => void lift(freeze.id),
          }
        : undefined
    },
    Sheet: () => (
      <Sheet
        open={sheet.isOpen()}
        title={projectId() ? 'Freeze releases' : 'Freeze all releases'}
        verb="Freeze"
        pending={actions.freeze.isPending}
        error={sheet.error(actions.freeze, 'Could not freeze')}
        onClose={sheet.close}
        onDone={() => void freeze()}
      >
        <Field
          kind="text"
          label="Reason"
          value={sheet.draft()?.reason ?? ''}
          error={sheet.wrong('reason')}
          onChange={sheet.field('reason')}
        />
        <Show when={everyApp() && projectId() !== undefined}>
          <Field
            kind="toggle"
            label="All apps"
            value={sheet.draft()?.every ?? false}
            onChange={sheet.field('every')}
          />
        </Show>
      </Sheet>
    ),
  }
}
