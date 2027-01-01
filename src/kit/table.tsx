// Kit: Table. Rows that share columns, with what narrows them above and how
// many there are below. A column holds one fact, on one line. The first column names the row and, when the row leads
// somewhere, is its link; the link covers the whole row. What was looked for,
// the order and how far down it went stay in the address.
import { Button as Press } from '@ui-sdk/solid/button'
import { Input } from '@ui-sdk/solid/input'
import { useSearchParams } from '@solidjs/router'
import type { JSX } from '@solidjs/web'
import {
  children,
  createMemo,
  createSignal,
  For,
  Loading,
  onCleanup,
  onFlush,
  Show,
} from 'solid-js'
import { Button } from './button'
import { Cover, type App } from './cover'
import { Face } from './face'
import { Icon } from './icon'
import { LazyMenu } from './lazy-menu'
import type { MenuItem } from './menu'
import { State, type StateName } from './state'
import {
  FEW,
  orderFrom,
  orderWord,
  PAGE,
  pagesFrom,
  ranks,
  turned,
} from './table-rows'

export interface Column<Item> {
  title: string
  cell: (item: Item) => JSX.Element
  /** Share of the free width. Defaults to 1. */
  grow?: number
  /** Words of any length: cut with dots where there is no room for them. */
  cut?: boolean
  /** A name somebody typed: whole while it is short, cut once it is not. */
  typed?: boolean
  /** As wide as its content and aligned to the end: times, sizes, counts. */
  fit?: boolean
  /** Stays on a phone. The first column always does. */
  keep?: boolean
  /** The first to go where the table has less room. */
  spare?: boolean
  /** The column is there only while some row has something to say in it. */
  has?: (item: Item) => boolean
  /** Which of two rows comes first when its heading is pressed. */
  sort?: (a: Item, b: Item) => number
}

/** Words to narrow the rows by, looked for by the screen or the daemon. */
export interface Finder {
  /** What the box says while it is empty: "Search builds". */
  label: string
  value: string
  onChange: (words: string) => void
}

function Named(props: { app?: App; face?: string; children: JSX.Element }) {
  return (
    <>
      <Show when={props.app}>{(app) => <Cover app={app()} quiet />}</Show>
      <Show when={props.face}>{(face) => <Face name={face()} />}</Show>
      <span>{props.children}</span>
    </>
  )
}

/** Long enough that the address changes once for a word, not for a letter. */
const SETTLES_MS = 250

/** What the address says a table shows, and a way to say something else. */
function useKept(place: () => string) {
  const [search, setSearch] = useSearchParams()
  const one = (key: 'q' | 'sort' | 'rows') => {
    const said = search[place() + key]
    return Array.isArray(said) ? said[0] : said
  }
  // Its own words come back from the address after more of them are typed.
  let wrote: string | undefined
  const [words, setWords] = createSignal((before?: string) => {
    const there = one('q') ?? ''
    if (before !== undefined && there === wrote) return before
    wrote = undefined
    return there
  })
  const keep = (next: { q?: string; sort?: string; rows?: number }) => {
    const said = Object.entries(next).map(([key, value]) => [
      place() + key,
      value || undefined,
    ])
    onFlush(() => setSearch(Object.fromEntries(said), { replace: true }))
  }
  let timer: ReturnType<typeof setTimeout> | undefined
  onCleanup(() => clearTimeout(timer))
  const settle = (next: string) => {
    clearTimeout(timer)
    if (next === (one('q') ?? '')) return
    wrote = next
    // Other words are another list, from its first page.
    keep({ q: next, rows: undefined })
  }
  return {
    words,
    type: (next: string) => {
      setWords(() => next)
      clearTimeout(timer)
      timer = setTimeout(settle, SETTLES_MS, next)
    },
    settle,
    sort: () => one('sort'),
    pages: () => pagesFrom(one('rows')),
    keep,
  }
}

/** What had no room is read in full by pointing at it. */
function tellCut(event: PointerEvent) {
  const { target } = event
  const cell = target instanceof Element && target.closest<HTMLElement>('.cell')
  if (!cell) return
  const cut = [cell, ...cell.querySelectorAll('span')].some(
    (part) => part.scrollWidth > part.clientWidth + 1 && part.clientWidth > 0,
  )
  if (cut) cell.title = cell.innerText
  else cell.removeAttribute('title')
}

export function Table<Item>(props: {
  label: string
  columns: [Column<Item>, ...Array<Column<Item>>]
  items: ReadonlyArray<Item>
  id: (item: Item) => string
  state?: (item: Item) => StateName
  /** The app each row is about; its cover stands before the name. */
  app?: (item: Item) => App | undefined
  /** The person each row is about. */
  face?: (item: Item) => string | undefined
  href?: (item: Item) => string | undefined
  menu?: (item: Item) => Array<MenuItem>
  /** Buttons that act on the row where it stands. A phone has them below. */
  acts?: (item: Item) => JSX.Element
  /** Every column stays until a phone, closer together. */
  whole?: boolean
  /** The row by name, for its menu, where it has no app and no face. */
  called?: (item: Item) => string
  /** A box over the rows. */
  search?: Finder
  /** The same for rows that are all here: the text a row is found by. */
  find?: { label: string; text: (item: Item) => string }
  /** The second table of a page keeps its place in the address by this name. */
  place?: string
  /** What else narrows them, at the end of that line. */
  tools?: JSX.Element
  /** How many there are, where these are only the first. */
  total?: number
  /** The one line said where no row is left. */
  nothing?: string
  /** What brings the rest of the rows. */
  children?: JSX.Element
}) {
  const place = createMemo(() => (props.place ? `${props.place}-` : ''))
  const kept = useKept(place)
  const columns = createMemo((): Array<Column<Item>> =>
    props.columns.filter(({ has }) => !has || props.items.some(has)),
  )
  /** A few rows need no search. A box that is there stays. */
  const many = createMemo(
    (before?: boolean) =>
      Boolean(before) || kept.words() !== '' || props.items.length > FEW,
  )
  const search = (): Finder | undefined =>
    props.search ??
    (props.find && many()
      ? { label: props.find.label, value: kept.words(), onChange: kept.type }
      : undefined)
  const order = createMemo(() =>
    orderFrom(
      kept.sort(),
      columns().map((column) => column.title),
    ),
  )
  const needle = () => (props.find ? kept.words().trim().toLowerCase() : '')
  const rows = createMemo((): ReadonlyArray<Item> => {
    const { find } = props
    const left =
      find && needle()
        ? props.items.filter((item) =>
            find.text(item).toLowerCase().includes(needle()),
          )
        : props.items
    const { by, down } = order() ?? {}
    const rule = columns().find((column) => column.title === by)?.sort
    if (!rule) return left
    const sorted = left.toSorted(rule)
    return down ? sorted.toReversed() : sorted
  })
  const turn = (title: string) =>
    kept.keep({ sort: orderWord(turned(order(), title)) })
  const sorting = (column: Column<Item>) =>
    order()?.by === column.title
      ? order()?.down
        ? 'descending'
        : 'ascending'
      : 'none'
  const tools = children(() => props.tools)
  const more = children(() => props.children)
  // A screen that asks for its pages itself has only those rows.
  const paged = () => Boolean(props.search) || more.toArray().some(Boolean)
  const shown = createMemo(() =>
    paged() ? rows() : rows().slice(0, kept.pages() * PAGE),
  )
  const total = () => Math.max(needle() ? 0 : (props.total ?? 0), rows().length)
  let body: HTMLDivElement | undefined
  const showMore = () => {
    const next = shown().length
    kept.keep({ rows: kept.pages() + 1 })
    // The button goes with the last page, so the cursor goes on to what came.
    setTimeout(() =>
      body?.children[next]
        ?.querySelector<HTMLElement>('a, button')
        ?.focus({ preventScroll: true }),
    )
  }
  // Buttons take the room of a column more.
  const lasts = createMemo(() =>
    ranks(columns()).map((last) => (props.acts && last > 0 ? last + 1 : last)),
  )
  const ends = (most: number) => {
    if (props.acts) return most ? 'auto' : ''
    return props.menu ? '28px' : ''
  }
  const tracks = (most: number) => {
    if (props.whole && most > 0 && most < 99) {
      return `minmax(150px, 1fr) repeat(${columns().length - 1}, auto)`
    }
    const wide = columns()
      .filter((column, index) =>
        most ? (lasts()[index] ?? 0) < most : index === 0 || column.keep,
      )
      .map((column, index) => {
        // On a phone the name takes the room its columns leave.
        if (!most && props.columns[0].fit) {
          return index === 0 ? 'minmax(0, 1fr)' : 'auto'
        }
        if (column.fit) return 'auto'
        // A short fact is never cut; words give way to it.
        const least = !most
          ? 'auto'
          : index === 0
            ? '140px'
            : column.cut
              ? '80px'
              : 'max-content'
        return `minmax(${least}, ${column.grow ?? 1}fr)`
      })
    return [props.state ? '16px' : '', ...wide, ends(most)]
      .filter(Boolean)
      .join(' ')
  }
  const style = createMemo(
    () => ({
      '--cols': tracks(99),
      '--cols-9': tracks(9),
      '--cols-7': tracks(7),
      '--cols-5': tracks(5),
      '--cols-4': tracks(4),
      '--cols-phone': tracks(0),
    }),
    {
      equals: (a, b) =>
        a['--cols'] === b['--cols'] && a['--cols-phone'] === b['--cols-phone'],
    },
  )
  const look = (column: Column<Item>, index: number) => [
    'cell',
    {
      end: column.fit && index > 0,
      typed: column.typed,
      hs: index > 0 && !column.keep,
      x4: (lasts()[index] ?? 0) >= 4,
      x5: (lasts()[index] ?? 0) >= 5,
      x7: (lasts()[index] ?? 0) >= 7,
      x9: (lasts()[index] ?? 0) >= 9,
    },
  ]
  const named = (item: Item) =>
    props.called?.(item) ?? props.app?.(item)?.name ?? props.face?.(item)

  return (
    <div class="list">
      <Show when={search() ?? tools.toArray().some(Boolean)}>
        <div class="tools">
          <Show when={search()}>
            {(box) => (
              <Input
                class="in"
                type="search"
                aria-label={box().label}
                placeholder={box().label}
                value={box().value}
                onValueChange={(next) => box().onChange(next)}
                onBlur={() => props.search ?? kept.settle(kept.words())}
              />
            )}
          </Show>
          {tools()}
        </div>
      </Show>
      <Show
        when={rows().length > 0}
        fallback={
          <div class="box">
            <div class="empty">{props.nothing ?? 'Nothing matches'}</div>
          </div>
        }
      >
        <div
          class={['tbl', { whole: props.whole }]}
          role="table"
          aria-label={props.label}
          style={style()}
          onPointerOver={tellCut}
        >
          <div role="rowgroup">
            <div class="th" role="row">
              <Show when={props.state}>
                <span role="columnheader">
                  <span class="sr">State</span>
                </span>
              </Show>
              <For each={columns()} keyed={(column) => column.title}>
                {(column, index) => (
                  <span
                    class={look(column(), index())}
                    role="columnheader"
                    aria-sort={column().sort ? sorting(column()) : undefined}
                  >
                    <Show when={column().sort} fallback={column().title}>
                      <Press onClick={() => turn(column().title)}>
                        {column().title}
                        <Icon
                          name={
                            sorting(column()) === 'none'
                              ? 'sort'
                              : sorting(column()) === 'ascending'
                                ? 'up'
                                : 'down'
                          }
                        />
                      </Press>
                    </Show>
                  </span>
                )}
              </For>
              <Show when={props.menu ?? props.acts}>
                <span class={{ hs: Boolean(props.acts) }} role="columnheader">
                  <span class="sr">Actions</span>
                </span>
              </Show>
            </div>
          </div>
          <div role="rowgroup" ref={(rowgroup) => (body = rowgroup)}>
            <For each={shown()} keyed={(item) => props.id(item)}>
              {(item) => {
                const name = () => (
                  <Named app={props.app?.(item())} face={props.face?.(item())}>
                    {props.columns[0].cell(item())}
                  </Named>
                )
                return (
                  <div role="row">
                    <Show when={props.state}>
                      {(state) => (
                        <span role="cell">
                          <State is={state()(item())} />
                        </span>
                      )}
                    </Show>
                    <For each={columns()} keyed={(column) => column.title}>
                      {(column, index) => (
                        <span class={look(column(), index())} role="cell">
                          <Show
                            when={index() === 0}
                            fallback={column().cell(item())}
                          >
                            <Show
                              when={props.href?.(item())}
                              fallback={<span class="t">{name()}</span>}
                            >
                              {(href) => (
                                <a class="t" href={href()}>
                                  {name()}
                                </a>
                              )}
                            </Show>
                          </Show>
                        </span>
                      )}
                    </For>
                    <Show when={props.acts}>
                      {(acts) => (
                        <span class="act acts" role="cell">
                          {acts()(item())}
                        </span>
                      )}
                    </Show>
                    <Show when={props.menu}>
                      {(menu) => (
                        <span class="act" role="cell">
                          <Show when={menu()(item()).length > 0}>
                            <Loading>
                              <LazyMenu
                                label={`Actions for ${named(item()) ?? 'this'}`}
                                items={menu()(item())}
                              />
                            </Loading>
                          </Show>
                        </span>
                      )}
                    </Show>
                  </div>
                )
              }}
            </For>
          </div>
        </div>
      </Show>
      <Show when={rows().length > 0 && total() > FEW}>
        <div class="foot">
          <span>
            {total() === 1 ? '1' : `1–${shown().length}`} of {total()}
          </span>
          <Show when={shown().length < rows().length} fallback={more()}>
            <Button onClick={showMore}>Show more</Button>
          </Show>
        </div>
      </Show>
    </div>
  )
}
