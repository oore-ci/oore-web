// The way to the page, in the bar over it. It arrives with the page, as that
// is what names its last step.
import { useLocation } from '@solidjs/router'
import { createMemo, For, Show } from 'solid-js'
import { session } from '../data/session'
import { Icon } from '../kit/icon'
import { onScreen } from '../kit/on-screen'
import { trailOf } from './trail'

export default function Crumbs() {
  const location = useLocation()
  const trail = createMemo(() =>
    trailOf(location.pathname, onScreen(), session().role),
  )
  return (
    <Show when={trail().length > 0}>
      <nav class="crumbs" aria-label="Breadcrumb">
        <For each={trail()} keyed={false}>
          {(step, index) => (
            <>
              <Show when={index > 0}>
                <Icon name="right" />
              </Show>
              <Show when={step().href} fallback={<span>{step().title}</span>}>
                <a href={step().href}>{step().title}</a>
              </Show>
            </>
          )}
        </For>
      </nav>
    </Show>
  )
}
