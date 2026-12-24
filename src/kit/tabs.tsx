// Kit: Tabs. At most seven, one level deep. The tab line carries only words
// and a count.
import {
  Tabs as Root,
  TabsIndicator,
  TabsList,
  TabsPanel,
  TabsTab,
} from '@ui-sdk/solid/tabs'
import type { JSX } from '@solidjs/web'
import {
  createSignal,
  For,
  Loading,
  onCleanup,
  onSettled,
  Show,
  untrack,
  useContext,
} from 'solid-js'
import { Unsaving } from './unsaved'

export interface Tab {
  id: string
  title: string
  /** How many it holds, or how it went: "2 failed". */
  count?: number | string
  body: () => JSX.Element
}

const MOST = 7
/** How wide the fade of the line is, in pixels, as in kit.css. */
const FADE = 40

export function Tabs(props: {
  label: string
  tabs: [Tab, Tab, ...Array<Tab>]
  /** The open tab, when the page keeps it in the address. */
  value?: string
  onChange?: (id: string) => void
}) {
  const shown = () => props.tabs.slice(0, MOST)
  const [active, setActive] = createSignal(() => props.value)
  const keeper = useContext(Unsaving)
  let list: HTMLDivElement | undefined
  // The line fades on the side where more tabs are out of sight. One is told
  // of whenever a tab gets cut or stops being so, whatever the reason.
  const edges = new IntersectionObserver(
    () => {
      if (!list) return
      const { scrollLeft, clientWidth, scrollWidth } = list
      list.toggleAttribute('data-before', scrollLeft > 1)
      list.toggleAttribute(
        'data-after',
        scrollLeft + clientWidth < scrollWidth - 1,
      )
    },
    { threshold: [0, 0.5, 0.95, 1] },
  )
  onCleanup(() => edges.disconnect())
  // On a narrow phone the open tab may be past the edge. The page itself does
  // not move.
  onSettled(() => {
    const on = list?.querySelector('[aria-selected="true"]')
    if (!list || !on) return
    const past =
      on.getBoundingClientRect().right - list.getBoundingClientRect().right
    // It stands clear of the fade there.
    if (past > -FADE) list.scrollLeft += past + FADE
  })
  const open = (id: string) => {
    // Over a shorter tab the line of tabs stays where it was pressed.
    const root = list?.parentElement
    const stage = root?.closest('.stage')
    if (root && stage) {
      const below =
        stage.getBoundingClientRect().bottom - root.getBoundingClientRect().top
      root.style.minHeight = stage.scrollTop > 0 ? `${below}px` : ''
    }
    if (props.value !== undefined) setActive(id)
    props.onChange?.(id)
  }
  return (
    <Root
      defaultValue={props.value === undefined ? props.tabs[0].id : undefined}
      value={active()}
      onValueChange={(next) => {
        if (next === null) return
        const id = String(next)
        // What was typed in the open tab is not lost without a word.
        if (keeper) keeper.leave(() => open(id))
        else open(id)
      }}
    >
      <TabsList
        aria-label={props.label}
        ref={(element) => {
          list = element
        }}
      >
        <For each={shown()} keyed={(tab) => tab.id}>
          {(tab) => (
            <TabsTab value={tab().id} ref={(on) => edges.observe(on)}>
              {tab().title}
              <Show when={tab().count !== undefined}> ({tab().count})</Show>
            </TabsTab>
          )}
        </For>
        <TabsIndicator />
      </TabsList>
      <For each={shown()} keyed={(tab) => tab.id}>
        {(tab) => (
          <TabsPanel value={tab().id}>
            {/* The tab opens at once and its rows follow. A page may hand
                over a fresh list of tabs; the body it first gave stays. */}
            <Loading fallback={<div class="skeleton" aria-busy="true" />}>
              {untrack(() => tab().body)()}
            </Loading>
          </TabsPanel>
        )}
      </For>
    </Root>
  )
}
