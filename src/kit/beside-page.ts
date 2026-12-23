// The list that is on screen beside the open page, and what it offers. The
// command bar reads it, as it reads the page from `on-screen.ts`.
import { createSignal } from 'solid-js'
import type { PageAct } from './on-screen'

/** A list beside the page, and what can be done with all of it. */
export interface Beside {
  name: string
  acts: Array<PageAct>
}

const [list, setList] = createSignal<() => Beside>()

/** The list on screen, while there is one. */
export const besidePage = (): Beside | undefined => list()?.()

/** A list says what it offers until it goes. */
export const putBeside = (read: () => Beside): (() => void) => {
  setList(() => read)
  return () => setList((now) => (now === read ? undefined : now))
}
