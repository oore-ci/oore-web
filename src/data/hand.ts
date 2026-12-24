// Whether a hand is moving over the page. A list that would change its rows
// just then waits a moment, so what a person reaches for stays where it is.
import { createMemo, createSignal, untrack } from 'solid-js'
import { inPlace } from './steady'

/** How long a hand rests before the page may move under it. */
const REST_MS = 700
/** A hand that never rests does not keep the page from the truth. */
const MOST_MS = 5000

const [moving, setMoving] = createSignal(false)
let began = 0
let last = 0
let listens = false

function settle(): void {
  const now = Date.now()
  if (now - last >= REST_MS || now - began >= MOST_MS) setMoving(false)
  else setTimeout(settle, REST_MS)
}

function moved(): void {
  last = Date.now()
  if (untrack(moving)) return
  began = last
  setMoving(true)
  setTimeout(settle, REST_MS)
}

function listen(): void {
  if (listens) return
  listens = true
  for (const kind of ['pointermove', 'pointerdown', 'pointerup']) {
    addEventListener(kind, moved, { capture: true, passive: true })
  }
}

/**
 * The same list, whose rows come, go and change places only while no hand
 * moves. What a row says is always the newest: `known` finds it, also when
 * it has just left the list.
 */
export function holdStill<T>(
  list: () => Array<T>,
  id: (item: T) => string,
  known: () => ReadonlyArray<T> = list,
): () => Array<T> {
  listen()
  return createMemo((shown?: Array<T>) => {
    const next = list()
    return shown && moving() ? inPlace(shown, known(), id) : next
  })
}
