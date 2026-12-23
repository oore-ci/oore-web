// The panel is what scrolls, not the window, so neither the browser nor the
// router keeps its place. A new page starts at the top; Back, Forward and a
// reload return to where the page was left, once it is that tall again. A
// tab or a filter is the same page and stays where it is.
import { useBeforeLeave, useLocation } from '@solidjs/router'
import { createEffect, onSettled } from 'solid-js'
import * as v from 'valibot'

const KEY = 'oore_scroll'
/** How long rows may take, and how long a page rests before it is whole. */
const PATIENCE_MS = 10_000
const REST_MS = 500

const keptSchema = v.pipe(
  v.string(),
  v.parseJson(),
  v.record(v.string(), v.number()),
)
const entrySchema = v.object({ _depth: v.number() })

/** The router numbers every entry of the history; this is its number. */
function entry(): number {
  const found = v.safeParse(entrySchema, history.state)
  return found.success ? found.output._depth : 0
}

function read(): Record<string, number> {
  try {
    const found = v.safeParse(keptSchema, sessionStorage.getItem(KEY))
    return found.success ? found.output : {}
  } catch {
    return {}
  }
}

const stage = () => document.querySelector('.stage')
const address = () => location.pathname + location.search

function keepPlaces() {
  const kept = read()
  /** Where the page goes when it is tall enough. */
  let wanted: number | undefined
  let path = location.pathname
  let shown = address()
  /** The number of its entry, for when the history has moved on. */
  let place = entry()

  const now = () => stage()?.scrollTop ?? 0
  const note = () => {
    // Between a page and its entry in the history, neither is the other's.
    if (wanted === undefined && address() === shown) kept[entry()] = now()
  }
  /** The last scroll may not have been heard yet when its page is left. */
  const leave = () => {
    if (wanted === undefined) kept[place] = now()
  }

  const goBackTo = (top: number) => {
    wanted = top
    const start = performance.now()
    let tall = 0
    let since = start
    const reach = () => {
      if (wanted !== top) return
      const panel = stage()
      const time = performance.now()
      const most = panel ? panel.scrollHeight - panel.clientHeight : 0
      if (most !== tall) {
        tall = most
        since = time
      }
      // A list that is shorter now ends where it ends.
      const whole =
        time - start > PATIENCE_MS ||
        (time - since > REST_MS && !panel?.querySelector('[aria-busy="true"]'))
      if (most < top && !whole) {
        requestAnimationFrame(reach)
        return
      }
      wanted = undefined
      if (panel) panel.scrollTop = top
    }
    reach()
  }

  const land = (next: { path: string; search: string }, back: boolean) => {
    if (next.path + next.search === shown) return
    wanted = undefined
    const panel = stage()
    if (next.path !== path && panel) panel.scrollTop = 0
    path = next.path
    shown = next.path + next.search
    // The router may write a new entry only after its page is drawn.
    place = entry() + Number(address() !== shown)
    const top = back ? kept[place] : undefined
    if (top === undefined) kept[place] = now()
    else goBackTo(top)
  }

  const quit = new AbortController()
  const heard = { capture: true, passive: true, signal: quit.signal }
  // A scroll does not bubble, and the panel may be drawn anew.
  document.addEventListener(
    'scroll',
    (event) => {
      if (event.target === stage()) note()
    },
    heard,
  )
  // Whoever moves the page meanwhile has decided where to be.
  for (const hand of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
    addEventListener(hand, () => (wanted = undefined), heard)
  }
  addEventListener(
    'pagehide',
    () => {
      try {
        sessionStorage.setItem(KEY, JSON.stringify(kept))
      } catch {
        // Storage is blocked: a reload starts at the top.
      }
    },
    heard,
  )

  const top = kept[entry()]
  const [load] = performance.getEntriesByType('navigation')
  const again =
    load instanceof PerformanceNavigationTiming && load.type !== 'navigate'
  if (again && top && !stage()?.scrollTop) goBackTo(top)
  else note()
  return { land, leave, stop: () => quit.abort() }
}

export function useScroll(): void {
  const location = useLocation()
  let places: ReturnType<typeof keepPlaces> | undefined
  // Back and Forward leave by a number of entries, a link to an address.
  let back = false
  useBeforeLeave((leaving) => {
    places?.leave()
    back = Number.isInteger(leaving.to)
  })
  onSettled(() => {
    places = keepPlaces()
    return places.stop
  })
  createEffect(
    () => ({ path: location.pathname, search: location.search }),
    (next) => {
      places?.land(next, back)
      back = false
    },
    { defer: true },
  )
}
