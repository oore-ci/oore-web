// Kit: Board, Ticket, Queue and Verdict. The one dark instrument on a page,
// first under its title. It holds what is alive right now and nothing else.
import type { JSX } from '@solidjs/web'
import { children, For, Show } from 'solid-js'
import { Cover, type App } from './cover'
import { Dial, type StateName } from './dial'
import { Facts } from './facts'

export function Board(props: {
  /** What the board is about, for people who hear the page. */
  label: string
  /** Tickets and a queue side by side, or one Verdict, or a Line. */
  children?: JSX.Element
  /** Tickets beside each other, as many as fit. */
  cells?: boolean
  /** The last line: a Strip, or what the board says when nothing is alive. */
  foot?: JSX.Element
}) {
  const body = children(() => props.children)
  const foot = children(() => props.foot)
  return (
    <section class="board" aria-label={props.label}>
      <Show when={body.toArray().length > 0}>
        <div class={{ cells: props.cells }}>{body()}</div>
      </Show>
      <Show when={foot.toArray().length > 0}>
        <div class="board-foot">{foot()}</div>
      </Show>
    </section>
  )
}

/** One thing that is moving: how far it is, what it is, and what is next. */
export function Ticket(props: {
  state: StateName
  share?: number
  /** What a person wants to know first: "5m left", "20%". */
  big: string
  /** Beside it: "about 14:37". */
  small?: string
  app?: App
  title: string
  meta?: string
  href?: string
  /** A Meter, and the buttons that act on it. */
  children?: JSX.Element
}) {
  const more = children(() => props.children)
  return (
    <div class="ticket">
      <Dial is={props.state} share={props.share} size="xl" />
      <div class="ticket-say">
        <span class="ticket-big">
          {props.big}
          <Show when={props.small}>
            <small>{props.small}</small>
          </Show>
        </span>
        <span class="ticket-what">
          <Show when={props.app}>
            {(app) => <Cover app={app()} size="s" />}
          </Show>
          <Show when={props.href} fallback={<span>{props.title}</span>}>
            <a class="t" href={props.href}>
              {props.title}
            </a>
          </Show>
        </span>
        <Show when={props.meta}>
          <span class="ticket-sub">{props.meta}</span>
        </Show>
      </div>
      <Show when={more.toArray().length > 0}>
        <div class="ticket-more">{more()}</div>
      </Show>
    </div>
  )
}

export interface Waiting {
  id: string
  state: StateName
  app?: App
  title: string
  /** "Queued 15m". */
  text: string
  href: string
}

/** What waits its turn, a line each. */
export function Queue(props: { items: ReadonlyArray<Waiting> }) {
  return (
    <div class="queue">
      <For each={props.items} keyed={(item) => item.id}>
        {(item) => (
          <a href={item().href}>
            <Dial is={item().state} />
            <Show when={item().app}>
              {(app) => <Cover app={app()} size="s" />}
            </Show>
            <span class="t">{item().title}</span>
            <span class="m">{item().text}</span>
          </a>
        )}
      </For>
    </div>
  )
}

/** How one thing stands, large: a dial with its number, and a sentence. */
export function Verdict(props: {
  state: StateName
  share?: number
  /** Inside the dial: "2m" over "of 15m". Without it the dial says it all. */
  big?: string
  small?: string
  title: string
  /** The one line that explains it. */
  why?: string
  facts?: ReadonlyArray<string>
  /** A Meter, on the right. */
  children?: JSX.Element
}) {
  const aside = children(() => props.children)
  // With a number inside, a share is drawn around it, not as a disc under it.
  const around = () => {
    if (props.big === undefined) return props.state
    if (props.state === 'halted') return 'bad'
    return props.state === 'rollout' || props.state === 'paused'
      ? 'run'
      : props.state
  }
  const filled = () => props.state === 'ok' || props.state === 'live'
  return (
    <div class="verdict">
      <span class={['hero', { filled: filled(), need: props.state === 'need' }]}>
        <Dial is={around()} share={props.share} size="hero" label="" />
        <Show when={props.big}>
          <span class="hero-say">
            {props.big}
            <Show when={props.small}>
              <small>{props.small}</small>
            </Show>
          </span>
        </Show>
      </span>
      <div class="verdict-say">
        <h2>
          <Dial is={props.state} share={props.share} size="m" />
          {props.title}
        </h2>
        <Show when={props.why}>
          <p>{props.why}</p>
        </Show>
        <Facts of={props.facts} />
      </div>
      <Show when={aside.toArray().length > 0}>
        <div class="verdict-side">{aside()}</div>
      </Show>
    </div>
  )
}
