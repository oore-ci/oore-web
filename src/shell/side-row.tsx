// A row of the sidebar that a person can pin, move and act on. What can be
// done stands beside its name, under a pointer or a key.
import { useLocation } from '@solidjs/router'
import { Button } from '@ui-sdk/solid/button'
import { createSignal, Show } from 'solid-js'
import type { KeptPlace } from '../data/kept-places'
import { flipPin, isPinned, movePin, pin, pins } from '../data/pins'
import { Cover, type App } from '../kit/cover'
import { Drawing } from '../kit/drawing'
import { LazyMenu } from '../kit/lazy-menu'
import type { MenuItem } from '../kit/menu'
import { isHere } from './places'
import { iconOf } from './icon-of'
import { PIN_ICON, UNPIN_ICON } from './settings-icons'

/** What is being dragged, for the row or the group it is dropped on. */
const [dragged, setDragged] = createSignal<KeptPlace>()
/** The row it is over, whose place it would take. */
const [over, setOver] = createSignal<string>()
export { dragged }

const letGo = () => {
  setDragged(undefined)
  setOver(undefined)
}

/** Drops what is dragged at the pin with this address, or after them all. */
export function dropAt(to?: string): void {
  const place = dragged()
  if (!place) return
  pin(place)
  if (to && to !== place.href) movePin(place.href, to)
  letGo()
}

export function SideRow(props: {
  place: KeptPlace
  /** The app it is or belongs to, whose logo it wears. */
  app?: App
  /** How it is doing: "bad", "need" or "run". */
  tone?: string
  menu: Array<MenuItem>
}) {
  const location = useLocation()
  const kept = () => isPinned(props.place.href)
  const at = (href: string) => location.pathname + location.search === href
  /** Under an app, unless what is open has a row of its own. */
  const on = () =>
    at(props.place.href) ||
    (!props.place.href.includes('?') &&
      isHere(location.pathname, props.place.href) &&
      !pins().some(
        (each) =>
          each.href !== props.place.href &&
          isHere(location.pathname, each.href),
      ))
  const name = () => props.place.title
  return (
    <div
      class="keeps"
      onDragOver={(event) => {
        if (dragged() && kept()) event.preventDefault()
      }}
      onDragEnter={() => setOver(kept() ? props.place.href : undefined)}
      onDrop={(event) => {
        if (!kept()) return
        event.preventDefault()
        event.stopPropagation()
        dropAt(props.place.href)
      }}
    >
      <a
        class={['nav', { on: dragged() ? over() === props.place.href : on() }]}
        href={props.place.href}
        aria-current={on() ? 'page' : undefined}
        title={
          props.place.of && props.place.of !== name()
            ? `${props.place.of} ${name()}`
            : name()
        }
        // The group it can be dropped in is drawn once the drag has begun.
        onDragStart={() => setTimeout(() => setDragged(props.place))}
        onDragEnd={letGo}
      >
        <Show
          when={props.app}
          fallback={<Drawing d={iconOf(props.place.href)} />}
        >
          {(app) => <Cover app={app()} size="s" quiet />}
        </Show>
        <span class="nm">{name()}</span>
        <Show when={props.tone}>
          {(tone) => <span class={['spot', tone()]} />}
        </Show>
      </a>
      <span class="ends">
        <Button
          class="btn q icon"
          aria-label={`${kept() ? 'Unpin' : 'Pin'} ${name()}`}
          title={kept() ? 'Unpin' : 'Pin'}
          onClick={() => flipPin(props.place)}
        >
          <Drawing d={kept() ? UNPIN_ICON : PIN_ICON} />
        </Button>
        <Show when={props.menu.length > 0}>
          <LazyMenu label={`More for ${name()}`} items={props.menu} />
        </Show>
      </span>
    </div>
  )
}
