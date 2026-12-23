// Where the keyboard goes when the button it pressed is gone.

/** A row of a section's card, or its foot. */
const PLACES = '.box > *'
const EVERY_MS = 100
const LOOKS = 15

/**
 * Call it before a press takes its own button away, and call what it gives
 * once the page has changed: the row that took its place has the focus, so
 * the keyboard does not start again from the top.
 */
export function stayNear(): () => void {
  const place = document.activeElement?.closest(PLACES)
  const box = place?.parentElement
  if (!place || !box) return () => {}
  const at = [...box.children].indexOf(place)
  let looks = LOOKS
  const look = () => {
    looks -= 1
    if (document.activeElement !== document.body) {
      // The button may be there a moment longer (`data/hand.ts`).
      if (looks > 0 && box.contains(document.activeElement))
        setTimeout(look, EVERY_MS)
      return
    }
    // Where the whole list went with its last row, the page's title is left.
    const title = document.querySelector<HTMLElement>('h1')
    if (title && !box.isConnected) title.tabIndex = -1
    const next = box.isConnected
      ? box.children[
          Math.min(at, box.children.length - 1)
        ]?.querySelector<HTMLElement>('a, button')
      : title
    next?.focus({ preventScroll: true })
  }
  return () => void requestAnimationFrame(look)
}
