// Kit: Page. A title, at most one primary action, and sections of rows.
import type { JSX } from '@solidjs/web'
import { createMemo, For, Loading, onSettled, Show } from 'solid-js'
import { ActButton, Button, type Act } from './button'
import { LazyMenu } from './lazy-menu'
import type { MenuItem } from './menu'
import { putOnScreen, type OnScreen, type PageAct } from './on-screen'
import { State, type StateName } from './state'

export interface Crumb {
  title: string
  href?: string
}

export interface Fact {
  label: string
  value: JSX.Element
}

const APP = /^\/apps\/[^/?]+(?:\?.*)?$/

export function Page(props: {
  title: string
  /** What the tab and the command bar call it, when the title is a sentence. */
  name?: string
  /** How far along the thing is, for the tab: "62%". */
  progress?: string
  crumbs?: Array<Crumb>
  /** Counts and values that describe the page, such as "2 running". */
  meta?: string
  state?: { is: StateName; text: string; meta?: string }
  facts?: Array<Fact>
  /** The things before and after this one. `[` and `]` follow them. */
  beside?: { prev?: Crumb; next?: Crumb }
  /** One Strip under the title, as wide as the page. */
  strip?: JSX.Element
  action?: Act
  menu?: Array<MenuItem>
  unsaved?: {
    count: number
    pending?: boolean
    onDiscard: () => void
    onSave: () => void
  }
  children?: JSX.Element
}) {
  // Read when the command bar opens, not on every change of the page.
  const acts = (): Array<PageAct> => {
    const lead = props.action
    return [
      ...(lead
        ? [
            {
              title: lead.verb,
              href: lead.href,
              run: () => lead.onAct?.(),
            },
          ]
        : []),
      ...(props.menu ?? []).map((item) => ({
        title: item.title,
        run: () => item.onAct(),
      })),
    ]
  }
  const screen = createMemo((): OnScreen => ({
    name: props.name ?? props.title,
    title: props.title,
    app: props.crumbs?.find((crumb) => APP.test(crumb.href ?? ''))?.title,
    progress: props.progress,
    thing: (props.crumbs?.length ?? 0) > 0,
    acts,
  }))
  onSettled(() => putOnScreen(screen))
  return (
    <div class="page">
      <Show when={props.crumbs?.length}>
        <nav class="crumbs" aria-label="Breadcrumb">
          <For each={props.crumbs} keyed={false}>
            {(crumb, index) => (
              <>
                <Show when={index > 0}> / </Show>
                <Show when={crumb().href} fallback={crumb().title}>
                  <a href={crumb().href}>{crumb().title}</a>
                </Show>
              </>
            )}
          </For>
          <span class="beside">
            <Show when={props.beside?.prev}>
              {(prev) => (
                <a rel="prev" href={prev().href} aria-label={prev().title}>
                  ← {prev().title}
                </a>
              )}
            </Show>
            <Show when={props.beside?.next}>
              {(next) => (
                <a rel="next" href={next().href} aria-label={next().title}>
                  {next().title} →
                </a>
              )}
            </Show>
          </span>
        </nav>
      </Show>
      <div class="head">
        <div>
          <h1>{props.title}</h1>
          <Show when={props.meta}>
            <div class="sub">{props.meta}</div>
          </Show>
          <Show when={props.state}>
            {(state) => (
              <div class="stateline">
                <State is={state().is} />
                <span class={{ bad: state().is === 'bad' }}>
                  {state().text}
                </span>
                <Show when={state().meta}>
                  <span class="m">{state().meta}</span>
                </Show>
              </div>
            )}
          </Show>
        </div>
        <div class="acts">
          <Show when={props.menu?.length}>
            <Loading>
              <LazyMenu items={props.menu ?? []} />
            </Loading>
          </Show>
          <Show when={props.action}>
            {(action) => <ActButton primary={!action().plain} act={action()} />}
          </Show>
        </div>
      </div>
      {props.strip}
      <Show when={props.facts?.length}>
        <dl class="facts">
          <For each={props.facts} keyed={(fact) => fact.label}>
            {(fact) => (
              <div>
                <dt>{fact().label}</dt>
                <dd>{fact().value}</dd>
              </div>
            )}
          </For>
        </dl>
      </Show>
      {props.children}
      <Show when={props.unsaved?.count ? props.unsaved : undefined}>
        {(unsaved) => (
          <div class="savebar">
            <span class="m">
              {unsaved().count} unsaved{' '}
              {unsaved().count === 1 ? 'change' : 'changes'}
            </span>
            <span class="acts">
              <Button onClick={() => unsaved().onDiscard()}>Discard</Button>
              <Button
                primary
                pending={unsaved().pending}
                onClick={() => unsaved().onSave()}
              >
                Save
              </Button>
            </span>
          </div>
        )}
      </Show>
    </div>
  )
}
