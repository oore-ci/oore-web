// The pages a person keeps in the sidebar, and the ones they opened last.
// Both are this browser's own, one list per Oore.
import { createMemo, createRoot, createSignal, untrack } from 'solid-js'
import { movedTo, placesFrom, withRecent, type KeptPlace } from './kept-places'
import { keep, kept } from './look'
import { session } from './session'

/** What the app's menu and the command bar both call it. */
export const PIN = 'Pin to sidebar'
export const UNPIN = 'Unpin'

const MOST_RECENT = 8

/** A list kept for one person on the Oore that is open. */
function shelf(name: string) {
  return createRoot(() => {
    const key = createMemo(() => {
      const { instance, userId } = session()
      return `${name}_${instance.id}_${userId ?? ''}`
    })
    const [places, setPlaces] = createSignal(() => placesFrom(kept(key())))
    const change = (
      next: (now: Array<KeptPlace>) => Array<KeptPlace>,
    ): void => {
      setPlaces((now) => {
        const places = next(now)
        keep(untrack(key), JSON.stringify(places))
        return places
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

/** Pins it where it was not, and unpins it where it was. */
export function flipPin(place: KeptPlace): void {
  if (isPinned(place.href)) unpin(place.href)
  else pin(place)
}

/** Puts a pin where another one is. */
export function movePin(href: string, to: string): void {
  pinned.change((now) => movedTo(now, href, to))
}

export function remember(place: KeptPlace): void {
  opened.change((now) => withRecent(now, place, MOST_RECENT))
}
