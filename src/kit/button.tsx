// Kit: Button. Filled for the one primary action, raised for the rest, quiet
// for tools inside a part. It is the UI SDK's Button, dressed with the kit's
// classes, for a press or for a link.
import { Button as Root } from '@ui-sdk/solid/button'
import type { JSX } from '@solidjs/web'
import { Show } from 'solid-js'
import { Icon, type IconName } from './icon'

/** One action as data: a verb, and either a place to go or a thing to do. */
export interface Act {
  verb: string
  href?: string
  onAct?: () => void
  pending?: boolean
  /** A small drawing before the verb. */
  icon?: IconName
  /** The drawing says it alone; the verb is its label and its tooltip. */
  bare?: boolean
  /** It stops or undoes something, so it is not drawn as the way forward. */
  plain?: boolean
  /** The single key that does the same. */
  key?: string
}

/** A key as a cap, drawn only where single keys act. */
export function Key(props: { of: string | undefined }) {
  return (
    <Show when={props.of}>
      <kbd class="key" aria-hidden="true">
        {props.of}
      </kbd>
    </Show>
  )
}

export function Button(props: {
  primary?: boolean
  quiet?: boolean
  /** It deletes something for good. */
  danger?: boolean
  href?: string
  pending?: boolean
  submit?: boolean
  /** It opens and folds what follows it; says which of the two it is now. */
  expanded?: boolean
  /** It shows only a drawing; this is what it says. */
  label?: string
  /** The single key that does the same, drawn on the button. */
  key?: string
  onClick?: () => void
  children: JSX.Element
}) {
  const look = () => [
    'btn',
    {
      pri: props.primary,
      q: props.quiet,
      danger: props.danger,
      icon: props.label !== undefined,
    },
  ]
  return (
    <Show
      when={props.href}
      fallback={
        <Root
          type={props.submit ? 'submit' : 'button'}
          class={look()}
          // Busy keeps its place in the tab order and takes no press.
          disabled={props.pending}
          focusableWhenDisabled
          aria-label={props.label}
          title={props.label}
          aria-busy={props.pending ? 'true' : undefined}
          aria-expanded={
            props.expanded === undefined
              ? undefined
              : props.expanded
                ? 'true'
                : 'false'
          }
          onClick={() => props.onClick?.()}
        >
          {props.children}
          <Key of={props.key} />
        </Root>
      }
    >
      <Root
        class={look()}
        aria-label={props.label}
        title={props.label}
        render={(link) => <a {...link} href={props.href} />}
      >
        {props.children}
        <Key of={props.key} />
      </Root>
    </Show>
  )
}

/** Renders an `Act`. Parts that take an action as data use this. */
export function ActButton(props: {
  act: Act
  primary?: boolean
  quiet?: boolean
}) {
  return (
    <Button
      primary={props.primary}
      quiet={props.quiet}
      label={props.act.bare ? props.act.verb : undefined}
      key={props.act.key}
      href={props.act.href}
      pending={props.act.pending}
      onClick={() => props.act.onAct?.()}
    >
      <Show when={props.act.icon}>{(icon) => <Icon name={icon()} />}</Show>
      <Show when={!props.act.bare}>{props.act.verb}</Show>
    </Button>
  )
}
