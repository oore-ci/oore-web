// Beside a list there is always something to read: where the address names
// nothing yet, the first row opens. On a phone the list is the page.
import { useLocation, useNavigate } from '@solidjs/router'
import { createEffect, onFlush } from 'solid-js'
import { links } from '../data/links'
import { useNarrow } from '../data/narrow'

export function useOpenFirst(
  /** Something is open already. */
  open: () => boolean,
  /** The address of the first row, once the list is here. */
  first: () => string | undefined,
) {
  const navigate = useNavigate()
  const narrow = useNarrow()
  createEffect(
    () => (open() || narrow() ? undefined : first()),
    (href) => {
      if (href) navigate(href, { replace: true })
    },
  )
}

/**
 * Shows another part of a list, under the list's own address: what was open
 * need not be in it, so the first row opens again.
 */
export function useNarrowTo(list: string) {
  const location = useLocation()
  const navigate = useNavigate()
  return (change: ReadonlyArray<[word: string, value: string | undefined]>) => {
    const words = new URLSearchParams(links.narrowed(location))
    for (const [word, value] of change) {
      if (value) words.set(word, value)
      else words.delete(word)
    }
    const href = words.size > 0 ? `${list}?${words}` : list
    onFlush(() => navigate(href))
  }
}
