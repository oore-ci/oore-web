// Kit: Section, Group, Row and Empty. A section is a heading over one
// bordered card of rows or fields. A card never holds another card.
import { Button as Press } from '@ui-sdk/solid/button'
import type { JSX } from '@solidjs/web'
import { children, Show } from 'solid-js'
import { ActButton, Button, type Act } from './button'
import { Cover, type App } from './cover'
import { stayNear } from './focus'
import { Icon } from './icon'
import { Badge, State, type StateName } from './state'
import { Face } from './face'
import { When } from './when'

export function Section(props: {
  /** Absent where the page's own title already says it. */
  title?: string
  count?: number
  /** Short rows stand side by side, for names with nothing else to say. */
  tiled?: boolean
  /** A value for the whole section, such as "Last run 1h ago". */
  aside?: string
  /** Where the full list lives, when this section shows only part of it. */
  all?: { title: string; href: string }
  /** Adds a row to the section, such as "Add person". */
  action?: Act
  /** What the sheet leaves out, on its last line. */
  rest?: Act
  /** What cannot be undone: its name and its edge are red. */
  danger?: boolean
  /** Its children are cards already: a Table, Stats. */
  bare?: boolean
  children: JSX.Element
}) {
  /** "5 more" goes when it is pressed; the first of the five has the focus. */
  const reveal = (act: Act): Act => ({
    ...act,
    onAct:
      act.onAct &&
      (() => {
        const stay = stayNear()
        act.onAct?.()
        stay()
      }),
  })
  return (
    <section class={['part', { tiled: props.tiled, danger: props.danger }]}>
      <Show when={props.title}>
        <div class="part-head">
          <h2>{props.title}</h2>
          <Show when={props.count !== undefined}>
            <span class="count">{props.count}</span>
          </Show>
          <span class="more">
            <Show when={props.aside}>
              <span>{props.aside}</span>
            </Show>
            <Show when={props.all}>
              {(all) => (
                <Button quiet href={all().href}>
                  {all().title}
                  <Icon name="right" />
                </Button>
              )}
            </Show>
            <Show when={props.action}>
              {(action) => <ActButton act={action()} />}
            </Show>
          </span>
        </div>
      </Show>
      <Show when={!props.bare} fallback={props.children}>
        <div class="box">
          {props.children}
          <Show when={props.rest}>
            {(rest) => (
              <div class="part-foot">
                <ActButton act={reveal(rest())} quiet />
              </div>
            )}
          </Show>
        </div>
      </Show>
    </section>
  )
}

/** Some of the rows under a line of their own, such as a day. */
export function Group(props: {
  title: string
  meta?: string
  /** One drawing for all its rows, such as a month in a Strip. */
  drawing?: JSX.Element
  children: JSX.Element
}) {
  return (
    <div class="group" role="group" aria-label={props.title}>
      <div class="group-head">
        <h2>{props.title}</h2>
        <Show when={props.meta}>
          <span>{props.meta}</span>
        </Show>
        <span class="group-drawing">{props.drawing}</span>
      </div>
      {props.children}
    </div>
  )
}

export function Row(props: {
  state?: StateName
  /** How far a run or a rollout is, 0 to 1. */
  share?: number
  /** The app it is about, on a page of more than one. */
  app?: App
  /** The person it is about. */
  face?: string
  /** Who did it, in a row that is a sentence: "Mina Patel" + "built #146". */
  by?: string
  /** What it is numbered or timed by, before its title: "#146", "14:05". */
  tag?: string
  title: JSX.Element
  meta?: JSX.Element
  href?: string
  /** What pressing the title does, where it leads nowhere: "Download". */
  press?: Act
  /**
   * It stands in a list of the same: its numbers and its buttons line up with
   * the rows around it, and on a phone they share the line under its words.
   */
  lined?: boolean
  /** For sentences to read: the text wraps, and the meta sits under it. */
  wrap?: boolean
  /** How it stands, in a word on its colour, at the end of the row. */
  badge?: { is: StateName; text?: string }
  /** Who started it, by name. */
  who?: string
  /** One drawing: a Strip, a Meter or a small Track. */
  drawing?: JSX.Element
  /** A number worth reading from across the desk: "20%". */
  number?: string
  /** The number is past what it may be. */
  over?: boolean
  /** How it went, in red when it went wrong. */
  end?: { text: string; bad?: boolean }
  /** How long ago, always last before a button. */
  when?: string
  /** The same, in seconds since the epoch: hovering gives the exact time. */
  at?: number
  children?: JSX.Element
}) {
  const led = () =>
    (props.state !== undefined && props.state !== 'none') ||
    props.app !== undefined ||
    props.face !== undefined ||
    props.by !== undefined
  /** Another site, such as a store's console, gets a tab of its own. */
  const away = () => props.href?.startsWith('https://') ?? false
  const title = () => (
    <>
      <Show when={props.by}>
        <b>{props.by}</b>{' '}
      </Show>
      {props.title}
    </>
  )
  const meta = children(() => props.meta)
  const drawing = children(() => props.drawing)
  // The title is the link and its hit area covers the row, so a row can
  // hold other links (a strip, a button) beside it.
  return (
    <div
      class={[
        'row',
        {
          wrap: props.wrap,
          lined: props.lined,
          said: props.by !== undefined,
        },
      ]}
    >
      <Show when={led()}>
        <span class="lead">
          <Show
            when={
              props.app === undefined && props.state !== 'none' && props.state
            }
          >
            {(state) => <State is={state()} share={props.share} />}
          </Show>
          <Show when={props.by ? props.tag : undefined}>
            <span class="tag">{props.tag}</span>
          </Show>
          <Show when={props.app}>{(app) => <Cover app={app()} />}</Show>
          <Show when={props.face ?? props.by}>
            {(face) => <Face name={face()} />}
          </Show>
        </span>
      </Show>
      <div class="cell">
        <Show
          when={props.href}
          fallback={
            <Show
              when={props.press}
              fallback={<span class="t">{title()}</span>}
            >
              {(press) => (
                <Press
                  class="t"
                  title={press().verb}
                  disabled={press().pending}
                  focusableWhenDisabled
                  onClick={() => press().onAct?.()}
                >
                  {title()}
                </Press>
              )}
            </Show>
          }
        >
          <a
            class="t"
            href={props.href}
            target={away() ? '_blank' : undefined}
            rel={away() ? 'noreferrer' : undefined}
          >
            {title()}
          </a>
        </Show>
        <Show when={meta.toArray().some(Boolean)}>
          <span class="m">{meta()}</span>
        </Show>
      </div>
      <div class={['r', { over: props.badge !== undefined }]}>
        <Show when={props.badge}>
          {(badge) => <Badge is={badge().is} text={badge().text} />}
        </Show>
        <Show when={props.who}>
          <span class="who">
            <Show when={props.who}>
              {(who) => (
                <>
                  <Face name={who()} />
                  <span>{who()}</span>
                </>
              )}
            </Show>
          </span>
        </Show>
        <Show when={drawing.toArray().some(Boolean)}>
          <span class="drawing">{drawing()}</span>
        </Show>
        <Show when={props.number}>
          <span class={['num', { bad: props.over }]}>{props.number}</span>
        </Show>
        <Show when={props.end}>
          {(end) => (
            <span class={['end', { bad: end().bad }]}>{end().text}</span>
          )}
        </Show>
        <Show when={props.when}>
          <span class="when">{props.when}</span>
        </Show>
        <Show when={props.at}>
          {(at) => (
            <span class="when">
              <When at={at()} />
            </span>
          )}
        </Show>
      </div>
      <div class="x">{props.children}</div>
    </div>
  )
}

/** A drawing with a line to itself, such as a pipeline's runs. */
export function Runs(props: { children: JSX.Element }) {
  return <div class="runs">{props.children}</div>
}

/** The one line a page or section shows when it has nothing to list. */
export function Empty(props: {
  /** Absent where the page's own title already says it. */
  title?: string
  action?: Act
}) {
  return (
    <div class="empty">
      <Show when={props.title}>
        <span>{props.title}</span>
      </Show>
      <Show when={props.action}>
        {(action) => <ActButton act={action()} />}
      </Show>
    </div>
  )
}
