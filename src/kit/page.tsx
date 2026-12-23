// Kit: Page. A bar with where you are and what you can do, the work under it,
// and beside that a column of what is known.
import type { JSX } from '@solidjs/web'
import { useBeforeLeave } from '@solidjs/router'
import {
  children,
  createEffect,
  createMemo,
  For,
  lazy,
  Loading,
  onSettled,
  Show,
} from 'solid-js'
import { ActButton, Button, type Act } from './button'
import { Cover, type App } from './cover'
import { State, type StateName } from './state'
import { Facts } from './facts'
import type { Option } from './field'
import { Icon } from './icon'
import { LazyMenu } from './lazy-menu'
import type { MenuItem } from './menu'
import { useBack } from './browse'
import { useOverlays } from './overlays'
import { putOnScreen, type OnScreen, type PageAct } from './on-screen'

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
    <section class="part">
      <Show when={props.title}>
        <div class="part-head">
          <h2>{props.title}</h2>
        </div>
      </Show>
      <dl class="values">
        <For each={props.facts} keyed={(fact) => fact.label}>
          {(fact) => (
            <div>
              <dt>{fact().label}</dt>
              <dd>{fact().value}</dd>
            </div>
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
  /** The list it is from, where a phone shows no other way back. */
  up?: string
  /** The app the page is about: its icon stands beside the title. */
  cover?: App
  /** Counts and values that describe the page, such as "2 running". */
  meta?: string
  state?: { is: StateName; text: string; meta?: string }
  /** What the facts are headed by: "Build". */
  about?: string
  facts?: Array<Fact>
  /** The things before and after this one. `[` and `]` follow them. */
  beside?: { prev?: Crumb; next?: Crumb }
  /** The one sentence that explains the title. */
  why?: string
  /** What else is known, under the facts: sections of short rows. */
  side?: JSX.Element
  /** What the page is narrowed to: a period, an app. */
  picks?: ReadonlyArray<Picked>
  action?: Act
  /** The other answer to the same question: "Deny" beside "Approve". */
  other?: Act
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
    const { other } = props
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
      ...(other ? [{ title: other.verb, run: () => other.onAct?.() }] : []),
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
  // What was typed and not saved is never lost without a word.
  const overlays = useOverlays()
  const unsavedCount = () => props.unsaved?.count ?? 0
  useBeforeLeave((leaving) => {
    const to = String(leaving.to)
    const stays =
      to.startsWith('?') || to.split('?')[0] === leaving.from.pathname
    if (unsavedCount() === 0 || stays || leaving.defaultPrevented) return
    leaving.preventDefault()
    void overlays
      .confirm({
        title: 'Leave without saving?',
        consequence:
          unsavedCount() === 1
            ? '1 change on this page is lost.'
            : `${unsavedCount()} changes on this page are lost.`,
        verb: 'Leave',
        keep: 'Stay',
      })
      .then((yes) => {
        if (yes) leaving.retry(true)
      })
  })
  createEffect(
    () => unsavedCount() > 0,
    (dirty) => {
      if (!dirty) return undefined
      const stay = (event: BeforeUnloadEvent) => event.preventDefault()
      addEventListener('beforeunload', stay)
      return () => removeEventListener('beforeunload', stay)
    },
  )
  const facts = () => (props.facts?.length ? props.facts : undefined)
  const side = children(() => props.side)
  const sided = () => side.toArray().some(Boolean) || facts() !== undefined
  /** A thing's title stands over the work; a list's is in the bar. */
  const thing = () => (props.crumbs?.length ?? 0) > 0
  const back = useBack()
  const up = () =>
    props.up ?? props.crumbs?.findLast((crumb) => crumb.href)?.href
  return (
    <div class="page">
      <header class="strip">
        <Show when={back() ?? up()}>
          {(href) => (
            <a class="btn q icon back" href={href()} aria-label="Back">
              <Icon name="left" />
            </a>
          )}
        </Show>
        <Show
          when={thing()}
          fallback={
            <div class="where">
              <Show when={props.cover}>
                {(app) => <Cover app={app()} size="s" />}
              </Show>
              <h1>{props.title}</h1>
              <Facts of={props.meta?.split(' · ')} />
            </div>
          }
        >
          <nav class="where" aria-label="Breadcrumb">
            <For each={props.crumbs} keyed={false}>
              {(crumb) => (
                <>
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
        <div class="acts">
          <Show when={props.beside?.prev ?? props.beside?.next}>
            <span class="beside">
              <Show when={props.beside?.prev}>
                {(prev) => (
                  <a
                    class="btn q icon"
                    rel="prev"
                    href={prev().href}
                    aria-label={`Previous, ${prev().title}`}
                    title={prev().title}
                  >
                    <Icon name="left" />
                  </a>
                )}
              </Show>
              <Show when={props.beside?.next}>
                {(next) => (
                  <a
                    class="btn q icon"
                    rel="next"
                    href={next().href}
                    aria-label={`Next, ${next().title}`}
                    title={next().title}
                  >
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
          <Show when={props.other}>
            {(other) => <ActButton act={other()} />}
          </Show>
          <Show when={props.action}>
            {(action) => <ActButton primary={!action().plain} act={action()} />}
          </Show>
        </div>
      </header>
      <div class={['body', { sided: sided() }]}>
        <div class="work">
          <Show when={thing() || props.why || props.state}>
            <div class="lede">
              <Show when={thing()}>
                <h1>{props.title}</h1>
              </Show>
              <Show when={props.why}>
                <p>{props.why}</p>
              </Show>
              <Show when={props.state}>
                {(state) => (
                  <div class={['stateline', state().is]}>
                    <State is={state().is} />
                    <span>{state().text}</span>
                    <Show when={state().meta}>
                      <span class="m">{state().meta}</span>
                    </Show>
                  </div>
                )}
              </Show>
              <Show when={thing()}>
                <Facts of={props.meta?.split(' · ')} />
              </Show>
            </div>
          </Show>
          {props.children}
        </div>
        <Show when={sided()}>
          <aside class="known">
            <Show when={facts()}>
              {(known) => <Values title={props.about} facts={known()} />}
            </Show>
            {side()}
          </aside>
        </Show>
      </div>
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
