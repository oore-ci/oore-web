// The bell: what is new among the things that need someone. Its dot goes once
// it has been opened, and each notice can be cleared. Home keeps the trouble
// itself until it is over.
import { Popover, PopoverContent, PopoverTrigger } from '@ui-sdk/solid/popover'
import { createEffect, createMemo, createSignal, For, Show } from 'solid-js'
import { BESIDE } from '../data/as-of'
import { clear, forgetOver, marks, markSeen } from '../data/cleared'
import type { Need } from '../data/needs'
import { uncleared, unseen } from '../data/notices'
import { since } from '../data/time'
import { askAgain, askNeedList, homeQueries } from '../data/use-needs'
import { Button } from '../kit/button'
import { Icon } from '../kit/icon'
import { State } from '../kit/state'

export default function Bell() {
  const [open, setOpen] = createSignal(false)
  /** What was new when the bell was opened, or came while it was open. */
  const [fresh, setFresh] = createSignal<ReadonlyArray<string>>([])
  const { list, whole } = askNeedList(homeQueries(true, BESIDE))
  const notices = createMemo(() => uncleared(list(), marks()))
  const news = createMemo(() => unseen(list(), marks()))
  const clearable = () => notices().filter((need) => !need.again)
  const tone = () =>
    news().length === 0
      ? undefined
      : news().some((need) => need.is === 'bad')
        ? 'bad'
        : 'need'

  createEffect(
    () => (open() ? news() : []),
    (found) => {
      if (found.length === 0) return
      setFresh((now) => [...now, ...found.map((need) => need.key)])
      markSeen(found)
    },
  )
  createEffect(
    () => (whole() ? list() : undefined),
    (all) => {
      if (all) forgetOver(all)
    },
  )

  let heading: HTMLHeadingElement | undefined
  let rows: HTMLDivElement | undefined
  /** The button that cleared is gone, so the next row's has the focus. */
  const clearAt = (needs: ReadonlyArray<Need>, at = 0) => {
    clear(needs)
    requestAnimationFrame(() => {
      const left = rows?.isConnected ? rows.children : undefined
      const next = left?.[Math.min(at, left.length - 1)]
      const button = next?.querySelector<HTMLElement>('button')
      ;(button ?? heading)?.focus({ preventScroll: !button })
    })
  }

  return (
    <Popover
      open={open()}
      onOpenChange={(next) => {
        if (next) setFresh([])
        setOpen(next)
      }}
    >
      <PopoverTrigger
        class="btn q icon bell"
        aria-label={
          news().length > 0
            ? `Notifications, ${news().length} new`
            : 'Notifications'
        }
      >
        <Icon name="bell" />
        <Show when={tone()}>{(is) => <span class={['spot', is()]} />}</Show>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} class="needs">
        <div class="part-head">
          <h2 ref={(element) => (heading = element)} tabindex="-1">
            Notifications
          </h2>
          <span class="more">
            <Show when={clearable().length > 0}>
              <Button quiet onClick={() => clearAt(clearable())}>
                Clear all
              </Button>
            </Show>
          </span>
        </div>
        <Show
          when={notices().length > 0}
          fallback={<div class="empty">No new notifications</div>}
        >
          <div ref={(element) => (rows = element)}>
            <For each={notices()} keyed={(need) => need.key}>
              {(need, at) => (
                <div class="todo">
                  <State is={need().mark ?? need().is} />
                  <Show
                    when={!need().again}
                    fallback={
                      <>
                        <span>{need().title}</span>
                        <Button onClick={() => void askAgain()}>
                          Try again
                        </Button>
                      </>
                    }
                  >
                    <a href={need().href ?? '/'} onClick={() => setOpen(false)}>
                      {need().title}
                    </a>
                    <span class="m">
                      {need().at ? since(need().at ?? 0) : ''}
                    </span>
                    <Show when={fresh().includes(need().key)}>
                      <span class="spot" role="img" aria-label="New" />
                    </Show>
                    <Button
                      quiet
                      label="Clear"
                      onClick={() => clearAt([need()], at())}
                    >
                      <Icon name="close" />
                    </Button>
                  </Show>
                </div>
              )}
            </For>
          </div>
        </Show>
      </PopoverContent>
    </Popover>
  )
}
