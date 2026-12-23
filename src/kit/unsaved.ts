// What was typed on a page and not saved. A part inside the page hands it
// over, and the page asks before it is lost: on the way to another page, and
// on the way to another tab.
import { createContext, onSettled, useContext } from 'solid-js'

export interface Unsaved {
  /** How many things were changed. Nothing is asked at 0. */
  count: number
  pending?: boolean
  onDiscard: () => void
  onSave: () => void
}

export interface Keeper {
  /** Reads what is unsaved from now on. Returns how to stop. */
  hold: (read: () => Unsaved | undefined) => () => void
  /** Goes at once, or once the person says what they typed may be lost. */
  leave: (go: () => void) => void
}

export const Unsaving = createContext<Keeper | undefined>(undefined)

/**
 * For a part of a page with a form of its own, such as a tab: the page draws
 * the same bar as for its `unsaved`, and asks before the tab or the page is
 * left. Call it once, in the body of the part:
 *
 *     useUnsaved(() => ({ count: changes(), pending, onDiscard, onSave }))
 */
export function useUnsaved(read: () => Unsaved | undefined): void {
  const keeper = useContext(Unsaving)
  onSettled(() => keeper?.hold(read))
}
