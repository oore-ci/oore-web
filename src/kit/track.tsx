// Kit: Track and Ticks. Track is a release's way to everyone: a piece for
// each step, filled as far as it has come and hatched where it is held.
// Ticks are a build's steps at list size.
import { createMemo, For, Show } from 'solid-js'

export interface Stop {
  /** "20%", "Production". */
  title: string
  is: 'done' | 'now' | 'held' | 'stop' | 'next'
  /** "Now, 15h", "in 9h". */
  note?: string
}

export function Track(props: { label: string; stops: ReadonlyArray<Stop> }) {
  return (
    <ol class="track" aria-label={props.label}>
      <For each={props.stops} keyed={(stop) => stop.title}>
        {(stop) => (
          <li class={stop().is}>
            <i />
            <b>{stop().title}</b>
            <span>{stop().note}</span>
          </li>
        )}
      </For>
    </ol>
  )
}

export interface Ran {
  state: 'ok' | 'run' | 'bad' | 'wait' | 'skip'
  /** Seconds. */
  length: number
}

const WIDTH = 120
const GAP = 2
const THIN = 2

/** The steps of a build in one drawing, no words but its label. */
export function Ticks(props: { label: string; steps: ReadonlyArray<Ran> }) {
  const drawn = createMemo(() => {
    const total = props.steps.reduce((sum, step) => sum + step.length, 0) || 1
    const room = WIDTH - GAP * (props.steps.length - 1)
    const free = Math.max(0, room - THIN * props.steps.length)
    let x = 0
    return props.steps.map((step) => {
      const width = THIN + (free * step.length) / total
      const at = x
      x += width + GAP
      return { state: step.state, x: at.toFixed(1), width: width.toFixed(1) }
    })
  })
  return (
    <Show when={props.steps.length > 0}>
      <svg
        class="ticks"
        viewBox={`0 0 ${WIDTH} 8`}
        width={WIDTH}
        height="8"
        role="img"
        aria-label={props.label}
      >
        <For each={drawn()} keyed={false}>
          {(step) => (
            <rect
              class={step().state}
              x={step().x}
              y="0"
              width={step().width}
              height="8"
              rx="2"
            />
          )}
        </For>
      </svg>
    </Show>
  )
}
