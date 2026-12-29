// Kit: Columns, Stats and Callout. How a page lays out its cards: two columns
// side by side, a line of numbers, and the one thing to read first.
import type { JSX } from '@solidjs/web'
import { children, For, Show } from 'solid-js'
import { ActButton, type Act } from './button'
import { Command } from './code'
import type { Lang } from './code-tokens'
import { staying } from './focus'
import { Badge, State, type StateName } from './state'

/** Two columns on a wide panel, one under the other on a narrow one. */
export function Columns(props: {
  side: JSX.Element
  /** The side leads where one column is all there is room for. */
  sideFirst?: boolean
  children: JSX.Element
}) {
  return (
    <div class={['cols', { lead: props.sideFirst }]}>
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
  /** How it moved, on the colour of whether that is good. */
  turn?: { is: StateName; text: string }
}

/** A few numbers beside each other, each on a card. */
export function Stats(props: { of: ReadonlyArray<Stat> }) {
  return (
    <div class="stats">
      <For each={props.of} keyed={(stat) => stat.title}>
        {(stat) => (
          <div class="stat">
            <span>{stat().title}</span>
            <Show when={stat().turn}>
              {(turn) => <Badge is={turn().is} text={turn().text} />}
            </Show>
            <b>{stat().value}</b>
            <Show when={stat().note}>
              <span class="m">{stat().note}</span>
            </Show>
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
  /** What the code is, where it is not an error: "Command". */
  codeLabel?: string
  lang?: Lang
  /** How far a run is, 0 to 1. */
  share?: number
  /** Said once to who cannot see it, when it ends: "Build #46 failed". */
  ending?: string
  acts?: ReadonlyArray<Act>
  children?: JSX.Element
}) {
  const more = children(() => props.children)
  return (
    <div class={['callout', { bad: props.is === 'bad' }]}>
      <State is={props.is} />
      <b>{props.title}</b>
      <Show when={props.code}>
        {(code) => (
          <Command
            value={code()}
            label={props.codeLabel ?? 'Error'}
            lang={props.lang}
          />
        )}
      </Show>
      {/* The line under it says the same in words. */}
      <Show when={props.share}>
        {(share) => (
          <span class="lane" aria-hidden="true">
            <i style={{ width: `${(share() * 100).toFixed(1)}%` }} />
          </span>
        )}
      </Show>
      <Show when={more.toArray().some(Boolean)}>
        <div class="m">{more()}</div>
      </Show>
      <span class="sr" role="status">
        {props.ending}
      </span>
      <Show when={props.acts?.length}>
        <div class="acts">
          <For each={props.acts} keyed={(act) => act.verb}>
            {(act) => <ActButton act={staying(act())} />}
          </For>
        </div>
      </Show>
    </div>
  )
}
