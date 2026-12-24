// Shared internal lazy handle for Menu so Page and Table avoid duplicating the
// chunk wrapper. Its room is kept while it loads, so nothing beside it moves.
import { lazy, Loading } from 'solid-js'
import type { MenuItem } from './menu'

const Menu = lazy(() =>
  import('./menu').then((module) => ({ default: module.Menu })),
)

export function LazyMenu(props: { label?: string; items: Array<MenuItem> }) {
  return (
    <Loading fallback={<span class="btn q icon" aria-hidden="true" />}>
      <Menu label={props.label} items={props.items} />
    </Loading>
  )
}
