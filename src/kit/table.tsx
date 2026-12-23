// Kit: Table. Rows that share columns, with what narrows them above and how
// many there are below. The first column names the row and, when the row leads
// somewhere, is its link; the link covers the whole row.
import { Button as Press } from '@ui-sdk/solid/button'
import { Input } from '@ui-sdk/solid/input'
import type { JSX } from '@solidjs/web'
import {
  children,
  createMemo,
  createSignal,
  For,
  Loading,
  Show,
} from 'solid-js'
import { Cover, type App } from './cover'
import { Face } from './face'
import { Icon } from './icon'
import { LazyMenu } from './lazy-menu'
import type { MenuItem } from './menu'
import { State, type StateName } from './state'

export interface Column<Item> {
  title: string
  cell: (item: Item) => JSX.Element
  /** Share of the free width. Defaults to 1. */
  grow?: number
  /** As wide as its content and aligned to the end: times, sizes, counts. */
  fit?: boolean
  /** Stays on a phone. The first column always does. */
  keep?: boolean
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
      <Show when={props.app}>{(app) => <Cover app={app()} />}</Show>
      <Show when={props.face}>{(face) => <Face name={face()} />}</Show>
      <span>{props.children}</span>
    </>
  )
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
  /** A box over the rows. */
  search?: Finder
  /** The same for rows that are all here: the text a row is found by. */
  find?: { label: string; text: (item: Item) => string }
  /** What else narrows them, at the end of that line. */
  tools?: JSX.Element
  /** How many there are, where these are only the first. */
  total?: number
  /** The one line said where no row is left. */
  nothing?: string
  /** What brings the rest of the rows. */
  children?: JSX.Element
}) {
  const [words, setWords] = createSignal('')
  const [order, setOrder] = createSignal<{ by: string; down: boolean }>()
  const search = (): Finder | undefined =>
    props.search ??
    (props.find
      ? { label: props.find.label, value: words(), onChange: setWords }
      : undefined)
  const rows = createMemo((): ReadonlyArray<Item> => {
    const needle = words().trim().toLowerCase()
    const { find } = props
    const left =
      find && needle
        ? props.items.filter((item) =>
            find.text(item).toLowerCase().includes(needle),
          )
        : props.items
    const { by, down } = order() ?? {}
    const rule = props.columns.find((column) => column.title === by)?.sort
    if (!rule) return left
    const sorted = left.toSorted(rule)
    return down ? sorted.toReversed() : sorted
  })
  const turn = (title: string) =>
    setOrder((now) => ({
      by: title,
      down: now?.by === title ? !now.down : false,
    }))
  const sorting = (column: Column<Item>) =>
    order()?.by === column.title
      ? order()?.down
        ? 'descending'
        : 'ascending'
      : 'none'
  const tools = children(() => props.tools)
  const more = children(() => props.children)
  const tracks = (phone: boolean) => {
    const columns = props.columns
      .filter((column, index) => !phone || index === 0 || column.keep)
      .map((column) =>
        column.fit ? 'auto' : `minmax(0, ${column.grow ?? 1}fr)`,
      )
    return [props.state ? '16px' : '', ...columns, props.menu ? '28px' : '']
      .filter(Boolean)
      .join(' ')
  }
  const style = createMemo(
    () => ({
      '--cols': tracks(false),
      '--cols-phone': tracks(true),
    }),
    {
      equals: (a, b) =>
        a['--cols'] === b['--cols'] && a['--cols-phone'] === b['--cols-phone'],
    },
  )
  const look = (column: Column<Item>, index: number) => [
    'cell',
    { end: column.fit && index > 0, hs: index > 0 && !column.keep },
  ]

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
        <div class="tbl" role="table" aria-label={props.label} style={style()}>
          <div role="rowgroup">
            <div class="th" role="row">
              <Show when={props.state}>
                <span role="columnheader" aria-label="State" />
              </Show>
              <For each={props.columns} keyed={(column) => column.title}>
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
              <Show when={props.menu}>
                <span role="columnheader" aria-label="Actions" />
              </Show>
            </div>
          </div>
          <div role="rowgroup">
            <For each={rows()} keyed={(item) => props.id(item)}>
              {(item) => {
                const named = () => (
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
                    <For each={props.columns} keyed={(column) => column.title}>
                      {(column, index) => (
                        <span class={look(column(), index())} role="cell">
                          <Show
                            when={index() === 0}
                            fallback={column().cell(item())}
                          >
                            <Show
                              when={props.href?.(item())}
                              fallback={<span class="t">{named()}</span>}
                            >
                              {(href) => (
                                <a class="t" href={href()}>
                                  {named()}
                                </a>
                              )}
                            </Show>
                          </Show>
                        </span>
                      )}
                    </For>
                    <Show when={props.menu}>
                      {(menu) => (
                        <span class="act" role="cell">
                          <Show when={menu()(item()).length > 0}>
                            <Loading>
                              <LazyMenu items={menu()(item())} />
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
      <Show when={props.total !== undefined && rows().length > 0}>
        <div class="foot">
          <span>
            1–{rows().length} of {Math.max(props.total ?? 0, rows().length)}
          </span>
          {more()}
        </div>
      </Show>
    </div>
  )
}
