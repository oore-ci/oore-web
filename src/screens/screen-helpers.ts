// Shared reactive hooks for screens: URL tabs, sheet drafts, action runners,
// unsaved form drafts, paged lists and artifact downloads.
import type { Artifact } from '@oore/client/models'
import { createSignal } from 'solid-js'
import { downloadAddress, installAddress } from '../data/build-actions'
import { saveFrom } from '../data/files'
import type { KeptPlace } from '../data/kept-places'
import { isPinned, PIN, pin, UNPIN, unpin } from '../data/pins'
import { refusal } from '../data/refusal'
import { useOverlays, type MenuItem } from '../kit'

export {
  offered,
  useAskedToAdd,
  usePagedList,
  useSheetDraft,
  useTabParam,
  useUnsavedDraft,
  useWords,
  type SheetMutationState,
  type SheetResettable,
} from './reactive-hooks'

export interface ConfirmCopy {
  title: string
  consequence: string
  verb: string
  keep?: string
  /** It cannot be taken back. */
  danger?: boolean
}

export interface ActionMessages<Made> {
  done?: string
  describe?: (made: Made) => string | undefined
  failed: string
}

/** Runs async screen actions with optional confirmation and uniform refusal toasts. */
export function useActionRunner() {
  const overlays = useOverlays()
  const run = async <Made>(
    work: () => Promise<Made>,
    messages: ActionMessages<Made>,
  ): Promise<Made | undefined> => {
    const pressed = document.activeElement
    try {
      const made = await work()
      const line = messages.describe ? messages.describe(made) : messages.done
      if (line) overlays.notify(line)
      return made
    } catch (cause) {
      overlays.fail(refusal(cause, messages.failed), pressed)
      return undefined
    }
  }
  const confirmAndRun = async <Made>(
    ask: ConfirmCopy,
    work: () => Promise<Made>,
    messages: ActionMessages<Made>,
  ): Promise<Made | undefined> => {
    const yes = await overlays.confirm(ask)
    if (!yes) return undefined
    return run(work, messages)
  }
  return { run, confirmAndRun }
}

/** The menu item that keeps a page in the sidebar, or lets go of it. */
export function pinItem(place: KeptPlace): MenuItem {
  return isPinned(place.href)
    ? { title: UNPIN, onAct: () => unpin(place.href) }
    : { title: PIN, onAct: () => pin(place) }
}

/** Opens artifact install or download URLs with per-artifact pending state. */
export function useArtifactOpen() {
  const overlays = useOverlays()
  const [openingId, setOpeningId] = createSignal<string>()
  /** Whether the browser took it. What the phone does next it never says. */
  const open = async (
    file: Artifact,
    how: 'install' | 'download',
  ): Promise<boolean> => {
    setOpeningId(file.id)
    try {
      if (how === 'install') location.assign(await installAddress(file.id))
      else saveFrom(file.name, await downloadAddress(file.id))
      return true
    } catch (cause) {
      overlays.fail(refusal(cause, `Could not ${how} ${file.name}`))
      return false
    } finally {
      setOpeningId((current) => (current === file.id ? undefined : current))
    }
  }
  return { openingId, open }
}
