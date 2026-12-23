// Kit: Browse, Item and Views. A list with the open thing beside it: picking
// another row changes what is beside the list and never the list. Where
// there is no room for both, the list is the page and the thing covers it.
import { Toggle, ToggleGroup } from '@ui-sdk/solid/toggle'
import type { JSX } from '@solidjs/web'
import {
  children,
  createContext,
  createEffect,
  Errored,
  For,
  Loading,
  onSettled,
  Show,
  useContext,
} from 'solid-js'
import { ActButton, Button, type Act } from './button'
import { Cover, type App } from './cover'
import { Failing } from './failing'
import type { Option } from './field'
import { Icon } from './icon'
import { LazyMenu } from './lazy-menu'
import type { MenuItem } from './menu'
import { putBeside } from './beside-page'
import { putOnScreen } from './on-screen'
import { Pending } from './pending'
import { State, type StateName } from './state'

/** The way back to the list, for the page beside it. */
const Back = createContext<() => string | undefined>(() => undefined)
export const useBack = () => useContext(Back)

/** Which rows a list shows: a few words beside each other. */
export function Views(props: {
  label: string
  value: string
  options: ReadonlyArray<Option>
  onChange: (id: string) => void
}) {
  return (
    <ToggleGroup
      class="views"
      aria-label={props.label}
      value={[props.value]}
      onValueChange={(next) => {
        const id = next.find((each) => each !== props.value)
        if (id !== undefined) props.onChange(String(id))
      }}
    >
      <For each={props.options} keyed={(option) => option.id}>
        {(option) => <Toggle value={option().id}>{option().title}</Toggle>}
      </For>
    </ToggleGroup>
  )
}

export function Browse(props: {
  title: string
  /** The list's own address. */
  href: string
  /** Something is open beside it. */
  open: boolean
  /** Which rows it shows. */
  views?: JSX.Element
  /** Narrows the list, drawn as a funnel. */
  filter?: Act
  menu?: Array<MenuItem>
  /** What it is narrowed to, and how to undo that. */
  only?: { text: string; onClear: () => void }
  list: JSX.Element
  children?: JSX.Element
}) {
  const Failed = useContext(Failing)
  onSettled(() =>
    putBeside(() => ({
      name: props.title,
      acts: [
        ...(props.filter ? [props.filter] : []).map((act) => ({
          title: act.verb,
          run: () => act.onAct?.(),
        })),
        ...(props.menu ?? []).map((item) => ({
          title: item.title,
          run: () => item.onAct(),
        })),
      ],
    })),
  )
  createEffect(
    () => (props.open ? undefined : props.title),
    (title) => {
      if (title === undefined) return
      putOnScreen(() => ({ name: title, title, thing: false, acts: () => [] }))
    },
  )
  return (
    <div class={['browse', { open: props.open }]}>
      <section class="list" aria-label={props.title}>
        <header class="strip">
          <h2>{props.title}</h2>
          <div class="acts">
            {props.views}
            <Show when={props.filter}>
              {(filter) => (
                <Button
                  quiet
                  label={filter().verb}
                  onClick={() => filter().onAct?.()}
                >
                  <Icon name="filter" />
                </Button>
              )}
            </Show>
            <Show when={props.menu?.length}>
              <Loading>
                <LazyMenu items={props.menu ?? []} />
              </Loading>
            </Show>
          </div>
        </header>
        <Show when={props.only}>
          {(only) => (
            <div class="only">
              <span>{only().text}</span>
              <Button
                quiet
                label="Clear filter"
                onClick={() => only().onClear()}
              >
                <Icon name="close" />
              </Button>
            </div>
          )}
        </Show>
        <div class="items">{props.list}</div>
      </section>
      <div class="detail">
        <Back value={() => props.href}>
          <Errored
            fallback={(cause, reset) => (
              <Loading>
                <Failed cause={cause()} onRetry={reset} />
              </Loading>
            )}
          >
            <Loading fallback={<Pending />}>{props.children}</Loading>
          </Errored>
        </Back>
      </div>
    </div>
  )
}

/** The states of a release that some people have. */
const STAGED = new Set<StateName>(['rollout', 'halted', 'paused'])

/** One thing in a list that opens beside it. */
export function Item(props: {
  href: string | undefined
  /** It is the one that is open. */
  on?: boolean
  app?: App
  state: StateName
  /** How far it is, 0 to 1. A rollout's is drawn under its words too. */
  share?: number
  title: string
  meta?: JSX.Element
  /** How long ago, or how long it has left. */
  when?: string
  act?: Act
  children?: JSX.Element
}) {
  const more = children(() => props.children)
  return (
    <div class={['item', { on: props.on }]}>
      <Show
        when={props.app}
        fallback={
          <span class="lone">
            <State is={props.state} share={props.share} />
          </span>
        }
      >
        {(app) => <Cover app={app()} state={props.state} share={props.share} />}
      </Show>
      <div class="cell">
        <Show when={props.href} fallback={<span class="t">{props.title}</span>}>
          <a
            class="t"
            href={props.href}
            aria-current={props.on ? 'true' : undefined}
          >
            {props.title}
          </a>
        </Show>
        <span class="m">{props.meta}</span>
      </div>
      <span class="when">
        <span>{props.when}</span>
        <Show when={props.act}>{(act) => <ActButton quiet act={act()} />}</Show>
      </span>
      <Show when={props.share !== undefined && STAGED.has(props.state)}>
        <span
          class={['share', props.state]}
          style={{ '--p': `${Math.round((props.share ?? 0) * 100)}%` }}
        />
      </Show>
      <Show when={more.toArray().some(Boolean)}>{more()}</Show>
    </div>
  )
}
