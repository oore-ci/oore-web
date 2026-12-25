// The notes a person has read and put away. Only what informs can be put
// away; what is broken or waits for someone stays until it is dealt with.
import { createSignal } from 'solid-js'
import * as v from 'valibot'
import { keep, kept } from './look'

const KEY = 'oore_read_notes'
/** Notes are asked for two days back, so older entries are never met again. */
const MOST = 50

const schema = v.pipe(v.string(), v.parseJson(), v.array(v.string()))

const found = v.safeParse(schema, kept(KEY))
const [dismissed, setDismissed] = createSignal(
  found.success ? found.output : [],
)

export { dismissed }

export function dismiss(note: string): void {
  setDismissed((now) => {
    const next = [note, ...now.filter((each) => each !== note)].slice(0, MOST)
    keep(KEY, JSON.stringify(next))
    return next
  })
}
