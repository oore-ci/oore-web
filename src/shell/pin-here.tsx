// Pins the open page to the sidebar, from the bar over it, where it
// stands beside the page's name on every page.
import { useLocation } from '@solidjs/router'
import { Toggle } from '@ui-sdk/solid/toggle'
import { createMemo, Show } from 'solid-js'
import { flipPin, isPinned, PIN, UNPIN } from '../data/pins'
import { Drawing } from '../kit/drawing'
import { onScreen } from '../kit/on-screen'
import { pinnable } from './pinnable'
import { PIN_ICON } from './settings-icons'

export default function PinHere() {
  const location = useLocation()
  const place = createMemo(() => pinnable(onScreen(), location.pathname))
  return (
    <Show when={place()}>
      {(here) => {
        const on = () => isPinned(here().href)
        return (
          <Toggle
            class="btn q icon"
            pressed={on()}
            onPressedChange={() => flipPin(here())}
            aria-label={PIN}
            title={on() ? UNPIN : PIN}
          >
            <Drawing d={PIN_ICON} />
          </Toggle>
        )
      }}
    </Show>
  )
}
