// The bell's marks: this browser's own, one set per person and Oore.
import { createMemo, createRoot, createSignal, untrack } from 'solid-js'
import { dismiss } from './dismissed'
import { keep, kept } from './look'
import type { Need } from './needs'
import { marked, marksFrom, remaining, type Marks } from './notices'
import { session } from './session'

const store = createRoot(() => {
  const key = createMemo(() => {
    const { instance, userId } = session()
    return `oore_bell_${instance.id}_${userId ?? ''}`
  })
  const [marks, setMarks] = createSignal(() => marksFrom(kept(key())))
  const change = (next: (now: Marks) => Marks): void => {
    setMarks((now) => {
      const after = next(now)
      if (after !== now) keep(untrack(key), JSON.stringify(after))
      return after
    })
  }
  // Another tab opened or cleared its bell: this one follows.
  addEventListener('storage', (event) => {
    if (event.key === untrack(key)) setMarks(marksFrom(event.newValue))
  })
  return { marks, change }
})

export const marks = store.marks

export const markSeen = (needs: ReadonlyArray<Need>): void =>
  store.change((now) => marked(now, needs, 'seen'))

export function clear(needs: ReadonlyArray<Need>): void {
  store.change((now) => marked(now, needs, 'cleared'))
  // A tester's note only informs, so cleared here it leaves Home too.
  for (const { note } of needs) if (note) dismiss(note)
}

/** Forgets what is over. Call it with a whole list only. */
export const forgetOver = (needs: ReadonlyArray<Need>): void =>
  store.change((now) => remaining(now, needs))
