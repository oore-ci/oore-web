// Is this window a phone's? Then the places are tabs at its foot and the bar
// holds only the search. One of the two is drawn, so each asks its counts once.
import { createSignal, onSettled } from 'solid-js'

/** Where the stylesheet folds the frame too. */
const PHONE = '(max-width: 719px)'

export function useNarrow(): () => boolean {
  const query = window.matchMedia(PHONE)
  const [narrow, setNarrow] = createSignal(query.matches)
  onSettled(() => {
    const follow = () => setNarrow(query.matches)
    query.addEventListener('change', follow)
    return () => query.removeEventListener('change', follow)
  })
  return narrow
}
