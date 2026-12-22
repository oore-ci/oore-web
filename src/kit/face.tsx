// Kit: Face. A person by their initials, in a colour their name gives. An
// account a tool uses is square; Oore itself wears the double O.
import { Avatar, AvatarFallback } from '@ui-sdk/solid/avatar'
import { createMemo, For, Show } from 'solid-js'
import { initials, isTool, toneOf } from './initials'

export const OORE = 'Oore'

export function Face(props: { name: string; size?: 'l' }) {
  const tone = createMemo(() => String(toneOf(props.name)))
  return (
    <Avatar
      class={[
        'face',
        props.size,
        { tool: isTool(props.name), oore: props.name === OORE },
      ]}
      style={{ '--hue': tone() }}
      role="img"
      aria-label={props.name}
      title={props.name}
    >
      <Show
        when={props.name === OORE}
        fallback={<AvatarFallback>{initials(props.name)}</AvatarFallback>}
      >
        <svg viewBox="0 0 34 16" aria-hidden="true">
          <circle class="o" cx="8" cy="8" r="6" stroke-width="3.4" />
          <circle cx="26" cy="8" r="8" />
        </svg>
      </Show>
    </Avatar>
  )
}

const MOST = 5

/** A group of people, as many as fit beside each other. */
export function Faces(props: { names: ReadonlyArray<string> }) {
  const rest = () => props.names.length - MOST
  return (
    <span class="faces">
      <For each={props.names.slice(0, MOST)}>
        {(name) => <Face name={name} />}
      </For>
      <Show when={rest() > 0}>
        <span class="face more">+{rest()}</span>
      </Show>
    </span>
  )
}
