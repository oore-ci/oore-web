// Kit: Columns, Stats and Callout. How a page lays out its cards: two columns
// side by side, a line of numbers, and the one thing to read first.
import type { JSX } from '@solidjs/web'
import { children, For, Show } from 'solid-js'
import { ActButton, type Act } from './button'
import { State, type StateName } from './state'

/** Two columns on a wide panel, one under the other on a narrow one. */
export function Columns(props: { side: JSX.Element; children: JSX.Element }) {
  return (
    <div class="cols">
      <div>{props.children}</div>
      <div>{props.side}</div>
    </div>
  )
}

export interface Stat {
  title: string
  value: string
  /** What it is out of, or how it compares: "12 more than before". */
  note?: string
}

/** A few numbers beside each other, each on a card. */
export function Stats(props: { of: ReadonlyArray<Stat> }) {
  return (
    <div class="stats">
      <For each={props.of} keyed={(stat) => stat.title}>
        {(stat) => (
          <div class="stat">
            <span>{stat().title}</span>
            <b>{stat().value}</b>
            <span class="m">{stat().note}</span>
          </div>
        )}
      </For>
    </div>
  )
}

/** Why a thing stands as it does, with the line that says so. */
export function Callout(props: {
  is: StateName
  title: string
  /** What the log said, in its own letters. */
  code?: string
  acts?: ReadonlyArray<Act>
  children?: JSX.Element
}) {
  const more = children(() => props.children)
  return (
    <div class={['callout', { bad: props.is === 'bad' }]}>
      <State is={props.is} />
      <b>{props.title}</b>
      <Show when={props.code}>
        <pre>{props.code}</pre>
      </Show>
      <Show when={more.toArray().some(Boolean)}>
        <div class="m">{more()}</div>
      </Show>
      <Show when={props.acts?.length}>
        <div class="acts">
          <For each={props.acts} keyed={(act) => act.verb}>
            {(act) => <ActButton act={act()} />}
          </For>
        </div>
      </Show>
    </div>
  )
}
