// Every settings page in the sidebar, one click from any other. The group
// folds under its own name.
import { useLocation } from '@solidjs/router'
import { createMemo, For, Show } from 'solid-js'
import { session } from '../data/session'
import { Drawing } from '../kit/drawing'
import { isHere, settingGroups } from './places'
import { SETTINGS_ICONS } from './settings-icons'
import { SideGroup } from './side-group'

export default function SettingsGroup(props: {
  /** Its icons stand alone, and say their names under a pointer. */
  named: boolean
}) {
  const location = useLocation()
  const groups = createMemo(() => settingGroups(session().role))
  return (
    <SideGroup title="Settings">
      <For each={groups()} keyed={(group) => group.title}>
        {(group) => (
          <>
            <Show when={group().title}>
              <div class="nav-sub">{group().title}</div>
            </Show>
            <For each={group().places} keyed={(place) => place.href}>
              {(place) => {
                const on = () => isHere(location.pathname, place().href)
                return (
                  <a
                    class={['nav', { on: on() }]}
                    href={place().href}
                    aria-current={on() ? 'page' : undefined}
                    title={props.named ? place().title : undefined}
                  >
                    <Drawing d={SETTINGS_ICONS.get(place().href) ?? ''} />
                    <span class="nm">{place().title}</span>
                  </a>
                )
              }}
            </For>
          </>
        )}
      </For>
    </SideGroup>
  )
}
