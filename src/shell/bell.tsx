// What needs attention, from any page. It lists what Home lists, so the two
// never disagree.
import { Popover, PopoverContent, PopoverTrigger } from '@ui-sdk/solid/popover'
import { createMemo, createSignal, For, Show } from 'solid-js'
import { BESIDE } from '../data/as-of'
import { since } from '../data/time'
import { homeQueries, useNeeds } from '../data/use-needs'
import { Icon } from '../kit/icon'
import { State } from '../kit/state'

const MOST = 8

export default function Bell() {
  const [open, setOpen] = createSignal(false)
  const needs = useNeeds(homeQueries(true, BESIDE))
  const tone = createMemo(() =>
    needs().some((need) => need.is === 'bad')
      ? 'bad'
      : needs().length > 0
        ? 'need'
        : undefined,
  )
  return (
    <Popover open={open()} onOpenChange={setOpen}>
      <PopoverTrigger
        class="btn q icon bell"
        aria-label={`Needs attention, ${needs().length}`}
      >
        <Icon name="bell" />
        <Show when={tone()}>{(is) => <span class={['spot', is()]} />}</Show>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} class="needs">
        <Show
          when={needs().length > 0}
          fallback={<div class="empty">Nothing needs attention</div>}
        >
          <For each={needs().slice(0, MOST)} keyed={(need) => need.key}>
            {(need) => (
              <a
                class="todo"
                href={need().href ?? '/'}
                onClick={() => setOpen(false)}
              >
                <State is={need().is} />
                <span class="nm">{need().title}</span>
                <span class="m">{need().at ? since(need().at ?? 0) : ''}</span>
              </a>
            )}
          </For>
          <Show when={needs().length > MOST}>
            <a class="todo" href="/" onClick={() => setOpen(false)}>
              <span class="nm">All {needs().length} on Home</span>
            </a>
          </Show>
        </Show>
      </PopoverContent>
    </Popover>
  )
}
