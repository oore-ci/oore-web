// Opens the command bar from a page, with words already in its line. The
// shell owns the bar; a page only asks for it.
import { createSignal } from 'solid-js'

export interface Asked {
  words: string
}

const [asked, setAsked] = createSignal<Asked>()

export { asked }

/** A new object each time, so asking twice opens it twice. */
export const openFind = (words = ''): void => {
  setAsked({ words })
}

/** The bar, on what can be built. */
export const openRun = (): void => openFind('Run ')
