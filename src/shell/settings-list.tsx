// Every settings page, one click from any other.
import { createMemo, For } from 'solid-js'
import { session } from '../data/session'
import { settingsFor } from './places'

export default function SettingsList() {
  const settings = createMemo(() => settingsFor(session().role))
  return (
    <nav class="settings" aria-label="Settings">
      <div class="strip">
        <h2>Settings</h2>
      </div>
      <div class="side-body">
        <For each={settings()} keyed={(place) => place.href}>
          {(place) => (
            <a class="nav" href={place().href}>
              {place().title}
            </a>
          )}
        </For>
      </div>
    </nav>
  )
}
