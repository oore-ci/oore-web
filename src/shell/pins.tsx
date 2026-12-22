// What a person pinned, in the top bar: an app by its cover, anything else
// by its name. It follows the first paint.
import { For, Show } from 'solid-js'
import { pins } from '../data/pins'
import { Cover } from '../kit/cover'

const APP = /^\/apps\/([^/?]+)$/
const MOST = 6

export default function Pins() {
  return (
    <Show when={pins().length > 0}>
      <nav class="pins" aria-label="Pinned">
        <For each={pins().slice(0, MOST)} keyed={(place) => place.href}>
          {(place) => (
            <a href={place().href} title={place().of ?? place().title}>
              <Show
                when={APP.exec(place().href)?.[1]}
                fallback={place().title}
              >
                {(id) => <Cover app={{ id: id(), name: place().title }} />}
              </Show>
            </a>
          )}
        </For>
      </nav>
    </Show>
  )
}
