// What the fields of a Sheet tell it: that something was typed that would be
// lost, and that it is back to what it was. Outside a sheet nobody listens.
import { createContext, useContext } from 'solid-js'

/** What a field can hold that is work to type or pick again. */
export type Held = string | number | ReadonlyArray<string> | ReadonlyArray<File>

export interface SheetForm {
  /** `field` went from `before` to `next` by the person's own hand. */
  typed: (field: symbol, before: Held, next: Held) => void
}

export const SheetForm = createContext<SheetForm>({ typed: () => {} })

/** Tells the sheet around it what a person typed into this one field. */
export function useTyped() {
  const form = useContext(SheetForm)
  const own = Symbol('field')
  return (before: Held, next: Held) => form.typed(own, before, next)
}

/** What a field's box calls with each new value: noted, then passed on. */
export function useChange<Value extends Held>(
  field: () => { value: Value; onChange: (value: Value) => void },
) {
  const typed = useTyped()
  return (next: Value) => {
    typed(field().value, next)
    field().onChange(next)
  }
}

/** Whether two values of a field are the same thing said twice. */
export const same = (one: Held | undefined, other: Held): boolean =>
  Array.isArray(one) && Array.isArray(other)
    ? one.length === other.length && one.every((each) => other.includes(each))
    : one === other

/** The fields that no longer hold what they held when the sheet opened. */
export function changes() {
  const first = new Map<symbol, Held>()
  const now = new Set<symbol>()
  return {
    typed: (field: symbol, before: Held, next: Held) => {
      if (!first.has(field)) first.set(field, before)
      if (same(first.get(field), next)) now.delete(field)
      else now.add(field)
    },
    any: () => now.size > 0,
    forget: () => {
      first.clear()
      now.clear()
    },
  }
}
