// A new page takes the focus to its heading, so a keyboard starts there and a
// screen reader says where it is. A tab or a filter is the same page.
import { useLocation } from '@solidjs/router'
import { createEffect, untrack } from 'solid-js'
import { onScreen } from '../kit/on-screen'

/** The open page's heading. */
const heading = () => document.querySelector<HTMLElement>('.stage h1')

/** Whether somebody is already at work: in a sheet, or in a field. */
function taken(): boolean {
  const now = document.activeElement
  return (
    now !== null &&
    (now.closest('[role="dialog"], [role="alertdialog"]') !== null ||
      now.matches('.stage :is(input, textarea)'))
  )
}

/** Gives the way past the sidebar, to the open page's heading. */
export function useArrival(): () => void {
  const location = useLocation()
  let path = untrack(() => location.pathname)
  let due = false
  /** The heading that was last gone to. */
  let last: HTMLElement | null = null
  const arrive = () => {
    const to = heading()
    // A page that took the place of one that failed takes its focus too.
    const lost = last !== null && document.activeElement === document.body
    if (!to || to === last || !(due || lost)) return
    due = false
    last = to
    if (!taken()) to.focus({ preventScroll: true })
  }
  createEffect(
    () => ({ next: location.pathname, page: onScreen() }),
    ({ next }) => {
      if (next !== path) due = true
      path = next
      // What was just closed, a menu or the command bar, lets go first.
      requestAnimationFrame(arrive)
    },
    { defer: true },
  )
  return () => {
    const to = heading()
    if (to) to.focus()
    // The sidebar is there first. The page gets the focus once it is drawn.
    else due = true
  }
}
