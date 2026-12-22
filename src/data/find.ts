// Finding a thing by its name. Every word typed has to start a word of the
// name; the better the name fits, the higher it ranks.
import type { App, StateName } from '../kit'

export interface Found {
  /** Unique across the whole command bar. */
  id: string
  title: string
  /** What it belongs to, said beside the title and searched as well. */
  of?: string | null
  /** Other words people type for it. */
  also?: string
  /** The app it is, drawn as its cover. */
  app?: App
  /** How it is doing, drawn as its dial. */
  is?: StateName
  href?: string
  run?: () => void
}

export interface FoundGroup {
  title: string
  items: Array<Found>
}

const WORDS = /[\s/·_.()#-]+/

const words = (text: string): Array<string> =>
  text.toLowerCase().split(WORDS).filter(Boolean)

/**
 * How well `query` names the item: 0 when it does not. A title that starts
 * with what was typed comes first, then a title that holds every word, then
 * the words found only beside it.
 */
export function fit(item: Found, query: string): number {
  const typed = query.trim().toLowerCase()
  if (!typed) return 1
  const title = item.title.toLowerCase()
  if (title === typed) return 5
  if (title.startsWith(typed)) return 4
  const asked = words(typed)
  if (asked.length === 0) return 0
  const inTitle = words(item.title)
  const starts = (among: Array<string>, word: string) =>
    among.some((each) => each.startsWith(word))
  if (asked.every((word) => starts(inTitle, word))) return 3
  const beside = [...inTitle, ...words(`${item.of ?? ''} ${item.also ?? ''}`)]
  return asked.every((word) => starts(beside, word)) ? 2 : 0
}

/** The best `most` items for what was typed, best first, ties as given. */
export function best(
  items: ReadonlyArray<Found>,
  query: string,
  most: number,
): Array<Found> {
  const ranked = items.flatMap((item) => {
    const score = fit(item, query)
    return score ? [{ item, score }] : []
  })
  return ranked
    .toSorted((a, b) => b.score - a.score)
    .slice(0, most)
    .map((each) => each.item)
}

/** Groups with nothing in them are left out. */
export function filled(groups: ReadonlyArray<FoundGroup>): Array<FoundGroup> {
  return groups.filter((group) => group.items.length > 0)
}
