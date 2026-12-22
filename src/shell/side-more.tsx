// The lower half of the sidebar: what a person pinned, and the settings. It
// follows the first paint, like everything that can be pressed there.
import { useLocation } from '@solidjs/router'
import { createMemo, createSignal, For, Show, untrack } from 'solid-js'
import { look, setLook } from '../data/look'
import { pins } from '../data/pins'
import { Button } from '../kit/button'
import type { Place } from './places'

export default function SideMore(props: { settings: Array<Place> }) {
  const location = useLocation()
  // Settings are opened now and then, the rest all day: their links fold
  // away until someone opens them or is on one of their pages.
  const inSettings = createMemo(() =>
    location.pathname.startsWith('/settings/'),
  )
  const [unfolded, setUnfolded] = createSignal(
    () => inSettings() || untrack(look).settings,
  )
  const fold = () => {
    const settings = !unfolded()
    setUnfolded(settings)
    setLook({ settings })
  }
  return (
    <>
      <Show when={pins().length > 0}>
        <nav class="nav pins" aria-label="Pinned">
          <div class="navh">Pinned</div>
          <For each={pins()} keyed={(place) => place.href}>
            {(place) => (
              <a href={place().href} title={place().of}>
                <span>{place().title}</span>
              </a>
            )}
          </For>
        </nav>
      </Show>
      <Show when={props.settings.length > 0}>
        <nav class="nav s" aria-label="Settings">
          <Button quiet expanded={unfolded()} onClick={fold}>
            Settings
          </Button>
          <Show when={unfolded()}>
            <For each={props.settings} keyed={(place) => place.href}>
              {(place) => (
                <a href={place().href}>
                  <span>{place().title}</span>
                </a>
              )}
            </For>
          </Show>
        </nav>
      </Show>
    </>
  )
}
