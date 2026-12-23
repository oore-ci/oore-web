// The way to the page, in the bar over it. It arrives with the page, as that
// is what names its last step.
import { useLocation } from '@solidjs/router'
import { createMemo, For, Show } from 'solid-js'
import { session } from '../data/session'
import { Icon } from '../kit/icon'
import { onScreen } from '../kit/on-screen'
import { isHere, placesFor, settingsFor } from './places'

interface Step {
  title: string
  href?: string
}

/** The way from a place to the page, as the bar shows it. */
function useTrail() {
  const location = useLocation()
  return createMemo((): Array<Step> => {
    const path = location.pathname
    const page = onScreen()
    const { role } = session()
    const settings = path.startsWith('/settings/')
    const root = (settings ? settingsFor(role) : placesFor(role)).find(
      (place) => isHere(path, place.href),
    )
    const own = (page?.crumbs ?? []).filter(
      (crumb) => crumb.href && crumb.href !== root?.href,
    )
    const trail: Array<Step> = [
      ...(settings ? [{ title: 'Settings' }] : []),
      ...(root && root.href !== path ? [root, ...own] : own),
      ...(page ? [{ title: page.title }] : []),
    ]
    return trail.length > 1 ? trail : []
  })
}

export default function Crumbs() {
  const trail = useTrail()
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
