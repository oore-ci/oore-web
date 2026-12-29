// The kinds of errors somebody picked for an app, which this browser keeps.
import { createSignal } from 'solid-js'
import {
  errorKind,
  flipped,
  kindChoices,
  pickedFrom,
  shownKinds,
  type ErrorKind,
} from './error-kinds'
import { keep, kept } from './look'
import { session } from './session'

const keyOf = (projectId: string) =>
  `oore_errors_${session().instance.id}_${projectId}`

/** Narrows a list of an app's errors to the kinds somebody picked for it. */
export function useErrorKinds<Of extends { kind: ErrorKind }>(
  projectId: () => string,
  all: () => ReadonlyArray<Of>,
) {
  const [picked, setPicked] = createSignal(() =>
    pickedFrom(kept(keyOf(projectId()))),
  )
  const choices = () => kindChoices(all())
  const there = () => choices().map(({ id }) => id)
  const values = () => shownKinds(picked(), there())
  return {
    choices,
    values,
    shown: () => {
      const wanted = values()
      return all().filter(({ kind }) => wanted.includes(kind))
    },
    flip: (id: string) => {
      const next = flipped(picked(), there(), errorKind(id))
      keep(keyOf(projectId()), next.join(','))
      setPicked(next)
    },
  }
}
