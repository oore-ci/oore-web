// Kit: Page. A title, at most one primary action, the board if the page has
// one, and sheets.
import type { JSX } from '@solidjs/web'
import { children, createMemo, For, lazy, Loading, onSettled, Show } from 'solid-js'
import { ActButton, Button, Key, type Act } from './button'
import { Cover, type App } from './cover'
import { Dial, type StateName } from './dial'
import { Facts } from './facts'
import type { Option } from './field'
import { Icon } from './icon'
import { LazyMenu } from './lazy-menu'
import type { MenuItem } from './menu'
import { putOnScreen, type OnScreen, type PageAct } from './on-screen'
import { Split } from './split'

export interface Crumb {
  title: string
  href?: string
  /** The app the crumb is; its cover stands before it. */
  app?: App
}

export interface Fact {
  label: string
  value: JSX.Element
}

export interface Picked {
  /** What is chosen: "Period". */
  label: string
  value: string
  options: ReadonlyArray<Option>
  onChange: (id: string) => void
}

const Pick = lazy(() => import('./pick'))

const APP = /^\/apps\/[^/?]+(?:\?.*)?$/

/** What is known about the page's thing, a value beside each name. */
export function Values(props: { title?: string; facts: ReadonlyArray<Fact> }) {
  return (
    <section class="sheet">
      <Show when={props.title}>
        <div class="sheet-head">
          <h2>{props.title}</h2>
        </div>
      </Show>
      <dl class="values">
        <For each={props.facts} keyed={(fact) => fact.label}>
          {(fact) => (
            <>
              <dt>{fact().label}</dt>
              <dd>{fact().value}</dd>
            </>
          )}
        </For>
      </dl>
    </section>
  )
}

export function Page(props: {
  title: string
  /** What the tab and the command bar call it, when the title is a sentence. */
  name?: string
  /** How far along the thing is, for the tab: "62%". */
  progress?: string
  crumbs?: Array<Crumb>
  /** The app the page is about: its cover stands beside the title. */
  cover?: App
  /** Counts and values that describe the page, such as "2 running". */
  meta?: string
  state?: { is: StateName; text: string; meta?: string }
  /** What the sheet of facts is headed by, such as a version. */
  about?: string
  facts?: Array<Fact>
  /** The things before and after this one. `[` and `]` follow them. */
  beside?: { prev?: Crumb; next?: Crumb }
  /** The Board. Lists and forms have none. */
  board?: JSX.Element
  /** The right column, under the facts. */
  side?: JSX.Element
  /** Both columns hold work, so they are nearly as wide. */
  even?: boolean
  /** What the page is narrowed to: a period, an app. */
  picks?: ReadonlyArray<Picked>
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
    app:
      props.cover?.name ??
      props.crumbs?.find((crumb) => APP.test(crumb.href ?? ''))?.title,
    progress: props.progress,
    thing: props.cover !== undefined || (props.crumbs?.length ?? 0) > 0,
    acts,
  }))
  onSettled(() => putOnScreen(screen))
  const facts = () => (props.facts?.length ? props.facts : undefined)
  const side = children(() => props.side)
  const sided = () =>
    side.toArray().some(Boolean) || facts() !== undefined
  return (
    <div class="page">
      <header class="head">
        <div class="pid">
          <Show when={props.cover}>
            {(app) => <Cover app={app()} size="xl" />}
          </Show>
          <div>
            <Show when={props.crumbs?.length}>
              <nav class="crumbs" aria-label="Breadcrumb">
                <For each={props.crumbs} keyed={false}>
                  {(crumb, index) => (
                    <>
                      <Show when={index > 0}>
                        <span aria-hidden="true">/</span>
                      </Show>
                      <Show when={crumb().app}>
                        {(app) => <Cover app={app()} size="s" />}
                      </Show>
                      <Show
                        when={crumb().href}
                        fallback={<span>{crumb().title}</span>}
                      >
                        <a href={crumb().href}>{crumb().title}</a>
                      </Show>
                    </>
                  )}
                </For>
              </nav>
            </Show>
            <div class={['say', { under: props.cover !== undefined }]}>
              <h1 class={{ thing: (props.crumbs?.length ?? 0) > 0 }}>
                {props.title}
              </h1>
              <Facts of={props.meta?.split(' · ')} />
            </div>
          </div>
        </div>
        <div class="acts">
          <Show when={props.beside?.prev ?? props.beside?.next}>
            <span class="beside">
              <Show when={props.beside?.prev}>
                {(prev) => (
                  <a
                    class="btn"
                    rel="prev"
                    href={prev().href}
                    aria-label={`Previous, ${prev().title}`}
                  >
                    <Icon name="left" />
                    {prev().title}
                    <Key of="[" />
                  </a>
                )}
              </Show>
              <Show when={props.beside?.next}>
                {(next) => (
                  <a
                    class="btn"
                    rel="next"
                    href={next().href}
                    aria-label={`Next, ${next().title}`}
                  >
                    <Key of="]" />
                    {next().title}
                    <Icon name="right" />
                  </a>
                )}
              </Show>
            </span>
          </Show>
          <For each={props.picks} keyed={(pick) => pick.label}>
            {(pick) => (
              <Loading
                fallback={
                  <span class="btn pick">
                    {
                      pick().options.find((each) => each.id === pick().value)
                        ?.title
                    }
                  </span>
                }
              >
                <Pick
                  label={pick().label}
                  value={pick().value}
                  options={pick().options}
                  onChange={pick().onChange}
                />
              </Loading>
            )}
          </For>
          <Show when={props.menu?.length}>
            <Loading>
              <LazyMenu items={props.menu ?? []} />
            </Loading>
          </Show>
          <Show when={props.action}>
            {(action) => <ActButton primary={!action().plain} act={action()} />}
          </Show>
        </div>
      </header>
      <Show when={props.state}>
        {(state) => (
          <div class={['stateline', state().is]}>
            <Dial is={state().is} />
            <span>{state().text}</span>
            <Show when={state().meta}>
              <span class="m">{state().meta}</span>
            </Show>
          </div>
        )}
      </Show>
      {props.board}
      <Show when={sided()} fallback={props.children}>
        <Split
          even={props.even}
          side={
            <>
              <Show when={facts()}>
                {(known) => <Values title={props.about} facts={known()} />}
              </Show>
              {side()}
            </>
          }
        >
          {props.children}
        </Split>
      </Show>
      <Show when={props.unsaved?.count ? props.unsaved : undefined}>
        {(unsaved) => (
          <div class="savebar">
            <span>
              {unsaved().count} unsaved{' '}
              {unsaved().count === 1 ? 'change' : 'changes'}
            </span>
            <Button onClick={() => unsaved().onDiscard()}>Discard</Button>
            <Button
              primary
              pending={unsaved().pending}
              onClick={() => unsaved().onSave()}
            >
              Save
            </Button>
          </div>
        )}
      </Show>
    </div>
  )
}
