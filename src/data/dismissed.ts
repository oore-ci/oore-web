// The notes a person has read and put away. Only what informs can be put
// away; what is broken or waits for someone stays until it is dealt with.
import { createSignal } from 'solid-js'
import * as v from 'valibot'

const KEY = 'oore_read_notes'
/** Notes are asked for two days back, so older entries are never met again. */
const MOST = 50

const schema = v.pipe(v.string(), v.parseJson(), v.array(v.string()))

function read(): Array<string> {
  try {
    const found = v.safeParse(schema, localStorage.getItem(KEY))
    return found.success ? found.output : []
  } catch {
    return []
  }
}

const [dismissed, setDismissed] = createSignal(read())

export { dismissed }

export function dismiss(note: string): void {
  setDismissed((now) => {
    const next = [note, ...now.filter((each) => each !== note)].slice(0, MOST)
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch {
      // Storage is blocked: put away until the page closes.
    }
    return next
  })
}
