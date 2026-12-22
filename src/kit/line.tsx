// Kit: Line. An app's way to its users: a lane for each store, a stop for
// each track, and at each stop the version that stands there.
import type { JSX } from '@solidjs/web'
import { For, Show, untrack } from 'solid-js'
import { ActButton, type Act } from './button'
import { Dial, type StateName } from './dial'

export interface Stop {
  id: string
  state: StateName
  share?: number
  /** "Open testing". */
  track: string
  /** "2.4.0 (141)". */
  version: string
  /** The word that says how it stands: "Halted at 50%". */
  said: string
  bad?: boolean
  /** What follows it: "50% in 9h". */
  next?: string
  href?: string
  /** A Meter. */
  meter?: () => JSX.Element
  acts?: ReadonlyArray<Act>
}

export interface Lane {
  title: string
  stops: ReadonlyArray<Stop>
}

export function Line(props: { lanes: ReadonlyArray<Lane> }) {
  return (
    <div class="line">
      <For each={props.lanes} keyed={(lane) => lane.title}>
        {(lane) => (
          <div class="lane" style={{ '--n': String(lane().stops.length) }}>
            <h2>{lane().title}</h2>
            <ol class="stops">
              <For each={lane().stops} keyed={(stop) => stop.id}>
                {(stop) => (
                  <li class="stop">
                    <span class="stop-dial">
                      <Dial is={stop().state} share={stop().share} size="l" />
                    </span>
                    <span class="stop-track">{stop().track}</span>
                    <Show
                      when={stop().href}
                      fallback={
                        <span class="stop-version">{stop().version}</span>
                      }
                    >
                      <a class="stop-version" href={stop().href}>
                        {stop().version}
                      </a>
                    </Show>
                    <span class="stop-state">
                      <b class={{ bad: stop().bad }}>{stop().said}</b>
                      <Show when={stop().next}> · {stop().next}</Show>
                    </span>
                    {untrack(() => stop().meter)?.()}
                    <Show when={stop().acts?.length}>
                      <span class="acts">
                        <For each={stop().acts} keyed={(act) => act.verb}>
                          {(act) => (
                            <ActButton act={act()} primary={!act().plain} />
                          )}
                        </For>
                      </span>
                    </Show>
                  </li>
                )}
              </For>
            </ol>
          </div>
        )}
      </For>
    </div>
  )
}
