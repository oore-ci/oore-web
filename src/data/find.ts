// Finding a thing by its name. Every word typed has to start a word of the
// name; the better the name fits, the higher it ranks. Only when nothing
// fits is a word that is a letter off taken for the one that was meant.
import type { App, StateName } from '../kit'

export interface Found {
  /** Unique across the whole command bar. */
  id: string
  title: string
  /** What it belongs to, said beside the title and searched as well. */
  of?: string | null
  /** Other words people call it by. They count as much as its title. */
  names?: string
  /** Words about it: a branch, an author, a state. They rank below. */
  also?: string
  /** The app it is, drawn as its cover. */
  app?: App
  /** The person it is, drawn as their face. */
  face?: string
  /** How it is doing, drawn as its dial. */
  is?: StateName
  href?: string
  run?: () => void
}

export interface FoundGroup {
  title: string
  items: Array<Found>
}

/** From here an item was named, not only described. */
const NAMED = 4

/** A version stays whole: "2.4.0" is not a 2, a 4 and a 0. */
const WORDS = /(?:[\s/·_,()#@+-]|\.(?!\d)|(?<!\d)\.)+/
const MARKS = /\p{M}/gu
const HUMP = /(?<=[a-z0-9])(?=[A-Z])/

const plain = (text: string): string =>
  text.normalize('NFD').replace(MARKS, '').toLowerCase()

const words = (text: string): Array<string> =>
  plain(text).split(WORDS).filter(Boolean)

/** "FlutterShop" is found by "shop" too. */
function titleWords(title: string): Array<string> {
  const whole = words(title)
  const parts = title
    .split(WORDS)
    .flatMap((word) => word.split(HUMP).slice(1))
    .map(plain)
  return [...whole, ...parts.filter(Boolean)]
}

interface Known {
  title: string
  /** The title as one word: "fluttershop" for "Flutter Shop". */
  joined: string
  names: Set<string>
  named: Array<string>
  beside: Array<string>
}

// An item keeps its words for as long as it lives, so that a letter typed
// costs a look at them and not the making of them.
const known = new WeakMap<Found, Known>()

function wordsOf(item: Found): Known {
  const before = known.get(item)
  if (before) return before
  const names = words(item.names ?? '')
  const own = titleWords(item.title)
  const made: Known = {
    title: plain(item.title),
    joined: words(item.title).join(''),
    names: new Set(names),
    named: [...own, ...names],
    beside: words(`${item.of ?? ''} ${item.also ?? ''}`),
  }
  known.set(item, made)
  return made
}

const starts = (among: ReadonlyArray<string>, word: string): boolean =>
  among.some((each) => each.startsWith(word))

/**
 * How well `query` names the item: 0 when it does not. The title itself
 * comes first, then a title that starts so or another name for it, then a
 * title that holds every word, then the words found only beside it.
 */
export function fit(item: Found, query: string): number {
  const typed = plain(query.trim())
  if (!typed) return 1
  const { title, joined, names, named, beside } = wordsOf(item)
  if (title === typed) return 5
  if (title.startsWith(typed) || names.has(typed)) return NAMED
  const asked = words(typed)
  if (asked.length === 0) return 0
  if (asked.every((word) => starts(named, word))) return 3
  if (joined.startsWith(asked.join(''))) return 3
  return asked.every((word) => starts(named, word) || starts(beside, word))
    ? 2
    : 0
}

function top(
  items: ReadonlyArray<Found>,
  score: (item: Found) => number,
  most: number,
): Array<Found> {
  return items
    .flatMap((item) => {
      const scored = score(item)
      return scored > 0 ? [{ item, scored }] : []
    })
    .toSorted((a, b) => b.scored - a.scored)
    .slice(0, most)
    .map((each) => each.item)
}

/** The best `most` items for what was typed, best first, ties as given. */
export const best = (
  items: ReadonlyArray<Found>,
  query: string,
  most: number,
): Array<Found> => top(items, (item) => fit(item, query), most)

/** How many letters a word may be off. A short one has to be right. */
const slips = (word: string): number =>
  word.length >= 9 ? 2 : word.length >= 5 ? 1 : 0

/**
 * The letters `typed` is off from the start of `word`: one put in, left out,
 * changed, or swapped with the next, each count as one.
 */
function off(typed: string, word: string): number {
  let two: Array<number> = []
  let last = Array.from({ length: word.length + 1 }, (_, at) => at)
  for (let i = 1; i <= typed.length; i++) {
    const row = [i]
    for (let j = 1; j <= word.length; j++) {
      const same = typed[i - 1] === word[j - 1]
      let least = Math.min(
        row[j - 1] + 1,
        last[j] + 1,
        last[j - 1] + (same ? 0 : 1),
      )
      if (
        i > 1 &&
        j > 1 &&
        typed[i - 1] === word[j - 2] &&
        typed[i - 2] === word[j - 1]
      ) {
        least = Math.min(least, two[j - 2] + 1)
      }
      row.push(least)
    }
    two = last
    last = row
  }
  return Math.min(...last)
}

/**
 * Items whose name is a letter or two off, the closest first. For when
 * nothing fits as it was typed.
 */
export function near(
  items: ReadonlyArray<Found>,
  query: string,
  most: number,
): Array<Found> {
  const asked = words(query)
  if (!asked.some((word) => slips(word) > 0)) return []
  const closeness = (item: Found): number => {
    const { named } = wordsOf(item)
    let wrong = 0
    for (const word of asked) {
      const may = slips(word)
      const least = starts(named, word)
        ? 0
        : may === 0
          ? 1
          : Math.min(...named.map((each) => off(word, each)))
      if (least > may) return 0
      wrong += least
    }
    return 1 / (1 + wrong)
  }
  return top(items, closeness, most)
}

/** Groups with nothing in them are left out. */
export function filled(groups: ReadonlyArray<FoundGroup>): Array<FoundGroup> {
  return groups.filter((group) => group.items.length > 0)
}

/**
 * The groups for what was typed, `most` rows in all. The one whose best row
 * fits best leads, so Enter takes it. What was named has the room first, and
 * then each kind has its turn, so no kind crowds out the others.
 */
export function share(
  groups: ReadonlyArray<FoundGroup>,
  query: string,
  most: number,
): Array<FoundGroup> {
  const ranked = filled(groups)
    .map(({ title, items }) => {
      const fits = items.map((item) => fit(item, query))
      return {
        title,
        items,
        lead: Math.max(...fits),
        named: fits.filter((score) => score >= NAMED).length,
        room: 0,
      }
    })
    .toSorted((a, b) => b.lead - a.lead)
  let left = most
  const deal = (wants: (group: (typeof ranked)[number]) => number) => {
    let gave = true
    while (left > 0 && gave) {
      gave = false
      for (const group of ranked) {
        if (left === 0 || group.room >= wants(group)) continue
        group.room += 1
        left -= 1
        gave = true
      }
    }
  }
  deal((group) => group.named)
  deal((group) => group.items.length)
  return filled(
    ranked.map(({ title, items, room }) => ({
      title,
      items: items.slice(0, room),
    })),
  )
}
