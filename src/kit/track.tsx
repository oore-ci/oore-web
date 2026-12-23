// Kit: Track and Stage. Track is a release's way to everyone: a piece for
// each step, filled as far as it has come and hollow where it is stopped.
// Stage is a release in a list: the thing, its state, how many people have it
// and what comes next.
import type { JSX } from '@solidjs/web'
import { For, Show } from 'solid-js'
import { Badge, type StateName } from './state'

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

export function Stage(props: {
  title: string
  href?: string
  /** Where it goes and which version: "App Store · 2.5.1 (146)". */
  meta?: string
  badge: { is: StateName; text?: string }
  /** The number at the end of the state's line: "20%". */
  end?: string
  /** 0 to 1, for what reaches people a share at a time. */
  share?: number
  /** What happens next. */
  note?: string
  children?: JSX.Element
}) {
  return (
    <div class="stage-row">
      <Show when={props.href} fallback={<b>{props.title}</b>}>
        <a class="t" href={props.href}>
          {props.title}
        </a>
      </Show>
      <span class="m">{props.meta}</span>
      <div>
        <Badge is={props.badge.is} text={props.badge.text} />
        <span class="m">{props.end}</span>
      </div>
      <Show when={props.share !== undefined}>
        <div class={['way', props.badge.is]} aria-hidden="true">
          <u style={{ width: `${(props.share ?? 0) * 100}%` }} />
        </div>
      </Show>
      <div>
        <span class="m">{props.note}</span>
        <span class="acts">{props.children}</span>
      </div>
    </div>
  )
}
