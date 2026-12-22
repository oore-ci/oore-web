// Kit: Cover. An app's own picture: two colours and one drawing made of the
// wordmark's rings and discs. It says which app, never how it is doing.
import { createMemo, Match, Switch } from 'solid-js'
import { coverLook } from './cover-look'

export interface App {
  id: string
  name: string
}

export function Cover(props: { app: App; size?: 's' | 'l' | 'xl' }) {
  const look = createMemo(() => coverLook(props.app.id))
  return (
    <span
      class={['cover', props.size]}
      style={{
        '--c1': `var(--app-${look().hue})`,
        '--c2': `var(--app-${look().hue}-2)`,
      }}
      role="img"
      aria-label={props.app.name}
      title={props.app.name}
    >
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <Switch>
          <Match when={look().art === 0}>
            <g class="o" stroke-width="12">
              <circle cx="0" cy="100" r="34" />
              <circle cx="0" cy="100" r="62" />
              <circle cx="0" cy="100" r="90" />
            </g>
            <circle cx="76" cy="24" r="14" />
          </Match>
          <Match when={look().art === 1}>
            <circle cx="38" cy="62" r="30" />
            <circle class="o" cx="68" cy="34" r="22" stroke-width="11" />
          </Match>
          <Match when={look().art === 2}>
            <path
              class="o"
              stroke-width="22"
              stroke-linecap="round"
              d="M22 22h0M50 22h0M78 22h0M22 50h0M78 50h0M22 78h0M50 78h0M78 78h0"
            />
            <circle class="o" cx="50" cy="50" r="8" stroke-width="6" />
          </Match>
          <Match when={look().art === 3}>
            <path d="M8 46a26 26 0 0 1 52 0zM40 54a26 26 0 0 0 52 0z" />
            <circle cx="76" cy="24" r="12" />
            <circle class="o" cx="24" cy="76" r="12" stroke-width="8" />
          </Match>
          <Match when={look().art === 4}>
            <circle class="o" cx="50" cy="50" r="32" stroke-width="12" />
            <circle cx="82" cy="50" r="15" />
            <circle cx="50" cy="50" r="9" />
          </Match>
          <Match when={look().art === 5}>
            <path d="M0 0h50a50 50 0 0 1-50 50zM100 100H50a50 50 0 0 1 50-50z" />
            <circle cx="72" cy="28" r="13" />
            <circle class="o" cx="28" cy="72" r="12" stroke-width="9" />
          </Match>
        </Switch>
      </svg>
    </span>
  )
}
