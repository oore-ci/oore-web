// Kit: Split. Two columns of sheets on a wide window, one below the other
// on a narrow one.
import type { JSX } from '@solidjs/web'

export function Split(props: {
  /** The right column. */
  side: JSX.Element
  /** Both columns hold work, so the right one is nearly as wide. */
  even?: boolean
  children: JSX.Element
}) {
  return (
    <div class={['cols', { even: props.even }]}>
      <div class="stack">{props.children}</div>
      <div class="stack">{props.side}</div>
    </div>
  )
}
