// Kit: Section, Group, Row, what a Row opens on, and Empty. A section is one white sheet: a
// heading line over rows or fields, and never another sheet.
import type { JSX } from '@solidjs/web'
import { children, Show } from 'solid-js'
import { ActButton, Button, type Act } from './button'
import { Cover, type App } from './cover'
import { Dial, type StateName } from './dial'
import { Face } from './face'
import { Icon } from './icon'

export function Section(props: {
  /** Absent where the page's own title already says it. */
  title?: string
  count?: number
  /** A value for the whole section, such as "Last run 1h ago". */
  aside?: string
  /** Where the full list lives, when this section shows only part of it. */
  all?: { title: string; href: string }
  /** Adds a row to the section, such as "Add person". */
  action?: Act
  /** What the sheet leaves out, on its last line. */
  rest?: Act
  children: JSX.Element
}) {
  return (
    <section class="sheet">
      <Show when={props.title}>
        <div class="sheet-head">
          <h2>{props.title}</h2>
          <Show when={props.count !== undefined}>
            <span class="n">{props.count}</span>
          </Show>
          <span class="more">
            <Show when={props.aside}>
              <span>{props.aside}</span>
            </Show>
            <Show when={props.all}>
              {(all) => <a href={all().href}>{all().title}</a>}
            </Show>
            <Show when={props.action}>
              {(action) => <ActButton act={action()} />}
            </Show>
          </span>
        </div>
      </Show>
      {props.children}
      <Show when={props.rest}>
        {(rest) => (
          <div class="sheet-foot">
            <ActButton act={rest()} quiet />
          </div>
        )}
      </Show>
    </section>
  )
}

/** Some of a sheet's rows under a line of their own, such as a day. */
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
        <h3>{props.title}</h3>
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
  /** Drawn larger, where how far it is matters. */
  large?: boolean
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
  /** For sentences to read: the text wraps, and the meta sits under it. */
  wrap?: boolean
  /** One line instead of two, for lists that are scanned. */
  dense?: boolean
  /** Who started it, by name. */
  who?: string
  /** One drawing: a Strip, a Meter or a small Track. */
  drawing?: JSX.Element
  /** A number worth reading from across the desk: "20%". */
  number?: string
  /** How it went, in red when it went wrong. */
  end?: { text: string; bad?: boolean }
  /** How long ago, always last before a button. */
  when?: string
  /** Shown under the row while it is open. */
  open?: JSX.Element
  children?: JSX.Element
}) {
  const led = () =>
    (props.state !== undefined && props.state !== 'none') ||
    props.app !== undefined ||
    props.face !== undefined ||
    props.by !== undefined
  const title = () => (
    <>
      <Show when={props.by}>
        <b>{props.by}</b>{' '}
      </Show>
      {props.title}
    </>
  )
  const opened = children(() => props.open)
  const meta = children(() => props.meta)
  const drawing = children(() => props.drawing)
  const isOpen = () => opened.toArray().some(Boolean)
  // The title is the link and its hit area covers the row, so a row can
  // hold other links (a strip, a button) beside it.
  return (
    <>
      <div
        class={[
          'row',
          {
            wrap: props.wrap,
            dense: props.dense,
            said: props.by !== undefined,
            open: isOpen(),
          },
        ]}
      >
        <Show when={led()}>
          <span class="lead">
            <Show when={props.state !== 'none' && props.state}>
              {(state) => (
                <Dial
                  is={state()}
                  share={props.share}
                  size={props.large ? 'm' : undefined}
                />
              )}
            </Show>
            <Show when={props.dense || props.by ? props.tag : undefined}>
              <span class="tag">{props.tag}</span>
            </Show>
            <Show when={props.app}>
              {(app) => (
                <Cover app={app()} size={props.dense ? 's' : undefined} />
              )}
            </Show>
            <Show when={props.face ?? props.by}>{(face) => <Face name={face()} />}</Show>
          </span>
        </Show>
        <div class="cell">
          <Show
            when={props.href}
            fallback={<span class="t">{title()}</span>}
          >
            <a class="t" href={props.href}>
              {title()}
            </a>
          </Show>
          <Show when={meta.toArray().some(Boolean)}>
            <span class="m">{meta()}</span>
          </Show>
        </div>
        <div class="r">
          <Show when={props.dense || props.who}>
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
          <Show when={props.dense || drawing.toArray().some(Boolean)}>
            <span class="drawing">{drawing()}</span>
          </Show>
          <Show when={props.number}>
            <span class="num">{props.number}</span>
          </Show>
          <Show when={props.end}>
            {(end) => (
              <span class={['end', { bad: end().bad }]}>{end().text}</span>
            )}
          </Show>
          <Show when={props.when}>
            <span class="when">{props.when}</span>
          </Show>
          {props.children}
        </div>
      </div>
      <Show when={isOpen()}>
        <div class="opened">{opened()}</div>
      </Show>
    </>
  )
}

/** Shows and folds what a row opens on. */
export function Fold(props: {
  /** The row it belongs to, for people who hear the page. */
  of: string
  open: boolean
  onToggle: () => void
}) {
  return (
    <Button
      label={`More on ${props.of}`}
      expanded={props.open}
      onClick={() => props.onToggle()}
    >
      <Icon name={props.open ? 'up' : 'down'} />
    </Button>
  )
}

/** What a row opens on: a line of facts, the reason, and what to do. */
export function Opened(props: {
  line?: string
  acts?: JSX.Element
  children?: JSX.Element
}) {
  return (
    <>
      <p class="opened-line">{props.line}</p>
      {props.children}
      <div class="acts">{props.acts}</div>
    </>
  )
}

/** A drawing with a line of the sheet to itself, such as a pipeline's runs. */
export function Runs(props: { children: JSX.Element }) {
  return <div class="runs">{props.children}</div>
}

/** The one line a page or section shows when it has nothing to list. */
export function Empty(props: { title: string; action?: Act }) {
  return (
    <div class="empty">
      <span>{props.title}</span>
      <Show when={props.action}>
        {(action) => <ActButton act={action()} />}
      </Show>
    </div>
  )
}
