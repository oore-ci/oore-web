// How much room the window has. On a phone the places are tabs at the foot
// and a list and the thing opened from it take turns; in a small window the
// sidebar starts as icons.
import { createSignal, onSettled } from 'solid-js'

/** Where the stylesheet folds the frame too. */
const PHONE = '(max-width: 799px)'
const SMALL = '(max-width: 1023px)'

function useWindow(asked: string): () => boolean {
  const query = window.matchMedia(asked)
  const [fits, setFits] = createSignal(query.matches)
  onSettled(() => {
    const follow = () => setFits(query.matches)
    query.addEventListener('change', follow)
    return () => query.removeEventListener('change', follow)
  })
  return fits
}

export const useNarrow = () => useWindow(PHONE)
export const useSmall = () => useWindow(SMALL)
