// Is there room for one column only? Then the places are tabs at the foot and
// a list and the thing opened from it take turns.
import { createSignal, onSettled } from 'solid-js'

/** Where the stylesheet folds the frame too. */
const PHONE = '(max-width: 799px)'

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
