// Opens the command bar from a page, with words already in its line. The
// shell owns the bar; a page only asks for it.
import { createSignal } from 'solid-js'

export interface Asked {
  words: string
  /** Pressed to run a build, not to look for something. */
  runs?: boolean
}

const [asked, setAsked] = createSignal<Asked>()

export { asked }

/** A new object each time, so asking twice opens it twice. */
export const openFind = (words = ''): void => {
  setAsked({ words })
}

const [keysAsked, setKeysAsked] = createSignal<object>()

export { keysAsked }

/** The list of every key, for a menu that offers it. */
export const openKeys = (): void => {
  setKeysAsked({})
}

/** The sheet of the one pipeline there is, or the bar on what can be built. */
export const openRun = (): void => {
  setAsked({ words: 'Run ', runs: true })
}
