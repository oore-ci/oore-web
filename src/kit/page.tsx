// Kit: Page. What it is and what can be done with it, then the work, and
// beside that a column of what is known. The way to it stands in the bar the
// shell draws over every page.
import type { JSX } from '@solidjs/web'
import { useBeforeLeave } from '@solidjs/router'
import {
  children,
  createEffect,
  createMemo,
  createSignal,
  For,
  lazy,
  Loading,
  onFlush,
  onSettled,
  Show,
  untrack,
} from 'solid-js'
import { ActButton, Button, type Act } from './button'
import type { App } from './cover'
import { Badge, type StateName } from './state'
import type { Option } from './field'
import { Icon } from './icon'
import { LazyMenu } from './lazy-menu'
import type { MenuItem } from './menu'
import { useOverlays } from './overlays'
import { asOf, putOnScreen, type OnScreen, type PageAct } from './on-screen'
import { Unsaving, type Keeper, type Unsaved } from './unsaved'

export interface Crumb {
  title: string
  href?: string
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
      <div class="box">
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
      </div>
    </section>
  )
}

export function Page(props: {
  title: string
  /**
   * What the tab, the way here and the command bar call it, when the title
   * says more: "#46", "2.4.0".
   */
  name?: string
  /** How far along the thing is, for the tab: "62%". */
  progress?: string
  crumbs?: Array<Crumb>
  /**
   * The app the page is about, or belongs to. A build and a release pass
   * theirs, `app={appOf(build())}`, and leave `crumbs` as they are. The tab
   * then says "#46 · NativePayments · Oore", and the way here is
   * "NativePayments > Builds > #46", where Builds are that app's builds.
   */
  app?: App
  /** What a pin of it opens, when that is more than its address. */
  keeps?: { title: string; href: string }
  /** Counts and values that describe the page, such as "2 running". */
  meta?: string
  /** Its state on a badge, and what follows from it in plain words. */
  state?: { is: StateName; text: string; meta?: string }
  /** What the facts are headed by, "Details" unless said. */
  about?: string
  facts?: Array<Fact>
  /** The things before and after this one. `[` and `]` follow them. */
  beside?: { prev?: Crumb; next?: Crumb }
  /** The one line under the title. */
  why?: string
  /** What else is known, under the facts: sections of short rows. */
  side?: JSX.Element
  /** What the page is narrowed to: a period, an app. */
  picks?: ReadonlyArray<Picked>
  action?: Act
  /** The other answer to the same question: "Deny" beside "Approve". */
  other?: Act
  menu?: Array<MenuItem>
  /** What the page's own rows do, for the command bar to find too. */
  finds?: Array<MenuItem>
  /**
   * What was typed and not saved. It gets a bar with Save and Discard, and
   * leaving the page or its tab asks first. A form inside a tab hands its own
   * over with `useUnsaved`.
   */
  unsaved?: Unsaved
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
      ...[...(props.finds ?? []), ...(props.menu ?? [])].map((item) => ({
        title: item.title,
        run: () => item.onAct(),
      })),
    ]
  }
  const screen = createMemo((): OnScreen => ({
    name: props.name ?? props.title,
    title: props.title,
    app:
      props.app?.name ??
      props.crumbs?.find((crumb) => APP.test(crumb.href ?? ''))?.title,
    appId: props.app?.id,
    progress: props.progress,
    crumbs: props.crumbs,
    keeps: props.keeps,
    thing: props.app !== undefined || (props.crumbs?.length ?? 0) > 0,
    acts,
  }))
  onSettled(() => putOnScreen(screen))
  // What was typed and not saved is never lost without a word.
  const overlays = useOverlays()
  const [held, setHeld] = createSignal<() => Unsaved | undefined>()
  const unsaved = createMemo(() => {
    const now = held()?.() ?? props.unsaved
    return now?.count ? now : undefined
  })
  const mayLose = () => {
    const count = unsaved()?.count
    return overlays.confirm({
      title: 'Leave without saving?',
      consequence:
        count === 1
          ? '1 change on this page is lost.'
          : `${count} changes on this page are lost.`,
      verb: 'Leave',
      keep: 'Stay',
    })
  }
  const keeper: Keeper = {
    hold: (read) => {
      setHeld(() => read)
      return () => setHeld((now) => (now === read ? undefined : now))
    },
    leave: (go) => {
      const typed = untrack(unsaved)
      if (!typed) {
        go()
        return
      }
      void untrack(mayLose).then((yes) => {
        if (!yes) return
        typed.onDiscard()
        onFlush(go)
      })
    },
  }
  useBeforeLeave((leaving) => {
    const { from, to } = leaving
    // Back and Forward leave by a number of entries, to who knows where.
    const next = new URL(String(to), new URL(from.pathname, location.origin))
    const stays =
      next.pathname === from.pathname &&
      next.searchParams.get('tab') ===
        new URLSearchParams(from.search).get('tab')
    if (!untrack(unsaved) || stays || leaving.defaultPrevented) return
    leaving.preventDefault()
    void untrack(mayLose).then((yes) => {
      if (yes) leaving.retry(true)
    })
  })
  let heading: HTMLHeadingElement | undefined
  let typed = false
  createEffect(
    () => unsaved() !== undefined,
    (dirty) => {
      if (!dirty) {
        // The bar that was pressed is gone, and the focus with it.
        if (typed && document.activeElement === document.body) {
          heading?.focus({ preventScroll: true })
        }
        return undefined
      }
      typed = true
      const stay = (event: BeforeUnloadEvent) => event.preventDefault()
      addEventListener('beforeunload', stay)
      return () => removeEventListener('beforeunload', stay)
    },
  )
  const facts = () => (props.facts?.length ? props.facts : undefined)
  const side = children(() => props.side)
  const sided = () => side.toArray().some(Boolean) || facts() !== undefined
  /** The facts, and how old they are when they could not be refreshed. */
  const meta = () => {
    const known = [...(props.meta?.split(' · ') ?? []), asOf()].filter(Boolean)
    return known.length > 0 ? known : undefined
  }
  const acting = () =>
    props.beside?.prev ??
    props.beside?.next ??
    props.action ??
    props.other ??
    ((props.picks?.length ?? 0) > 0 || (props.menu?.length ?? 0) > 0)
  return (
    <div class="page">
      <header class="lede">
        {/* A new page takes the focus here, and so does what was saved. */}
        <h1
          ref={(element) => {
            heading = element
          }}
          tabindex="-1"
        >
          {props.title}
        </h1>
        <Show when={props.why}>
          <p>{props.why}</p>
        </Show>
        <Show when={props.state ?? meta()}>
          <div class="meta">
            <Show when={props.state}>
              {(state) => (
                <>
                  <Badge is={state().is} text={state().text} />
                  <Show when={state().meta}>
                    <span>{state().meta}</span>
                  </Show>
                </>
              )}
            </Show>
            <For each={meta()} keyed={false}>
              {(fact) => <span>{fact()}</span>}
            </For>
          </div>
        </Show>
        <Show when={acting()}>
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
              {(action) => (
                <ActButton primary={!action().plain} act={action()} />
              )}
            </Show>
          </div>
        </Show>
      </header>
      <div class={['body', { sided: sided() }]}>
        <div class="work">
          <Unsaving value={keeper}>{props.children}</Unsaving>
        </div>
        <Show when={sided()}>
          <aside class="known" aria-label={props.about ?? 'Details'}>
            <Show when={facts()}>
              {(known) => (
                <Values title={props.about ?? 'Details'} facts={known()} />
              )}
            </Show>
            {side()}
          </aside>
        </Show>
      </div>
      <Show when={unsaved()}>
        {(typed) => (
          <div class="savebar">
            <span>
              {typed().count} unsaved{' '}
              {typed().count === 1 ? 'change' : 'changes'}
            </span>
            <Button onClick={() => typed().onDiscard()}>Discard</Button>
            <Button
              primary
              pending={typed().pending}
              onClick={() => typed().onSave()}
            >
              Save
            </Button>
          </div>
        )}
      </Show>
    </div>
  )
}
