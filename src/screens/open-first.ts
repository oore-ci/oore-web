// Beside a list there is always something to read: where the address names
// nothing yet, the first row opens. On a phone the list is the page.
import { useNavigate } from '@solidjs/router'
import { createEffect } from 'solid-js'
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
