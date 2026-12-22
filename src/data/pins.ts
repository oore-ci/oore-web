// The pages a person keeps in the sidebar, and the ones they opened last.
// Both are this browser's own, one list per Oore.
import { createMemo, createRoot, createSignal, untrack } from 'solid-js'
import { placesFrom, withRecent, type KeptPlace } from './kept-places'
import { session } from './session'

/** What the pages and the command bar both call it. */
export const PIN = 'Pin to sidebar'
export const UNPIN = 'Unpin from sidebar'

const MOST_RECENT = 8

function read(key: string): Array<KeptPlace> {
  try {
    return placesFrom(localStorage.getItem(key))
  } catch {
    return []
  }
}

function write(key: string, places: ReadonlyArray<KeptPlace>): void {
  try {
    localStorage.setItem(key, JSON.stringify(places))
  } catch {
    // Storage is blocked: the list lasts until the page closes.
  }
}

/** A list kept for one person on the Oore that is open. */
function shelf(name: string) {
  return createRoot(() => {
    const key = createMemo(() => {
      const { instance, userId } = session()
      return `${name}_${instance.id}_${userId ?? ''}`
    })
    const [places, setPlaces] = createSignal(() => read(key()))
    const change = (
      next: (now: Array<KeptPlace>) => Array<KeptPlace>,
    ): void => {
      setPlaces((now) => {
        const kept = next(now)
        write(untrack(key), kept)
        return kept
      })
    }
    return { places, change }
  })
}

const pinned = shelf('oore_pins')
const opened = shelf('oore_recent')

export const pins = pinned.places
export const recents = opened.places

export function isPinned(href: string): boolean {
  return pins().some((each) => each.href === href)
}

export function pin(place: KeptPlace): void {
  pinned.change((now) =>
    now.some((each) => each.href === place.href) ? now : [...now, place],
  )
}

export function unpin(href: string): void {
  pinned.change((now) => now.filter((each) => each.href !== href))
}

export function remember(place: KeptPlace): void {
  opened.change((now) => withRecent(now, place, MOST_RECENT))
}
