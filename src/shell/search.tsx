// The sidebar's Search button, and the keys that go with it. Opens with a
// click or with Cmd or Ctrl + K. The command bar itself loads on first use,
// and is on its way as soon as the pointer or the focus reaches the button.
import { useLocation, useNavigate } from '@solidjs/router'
import { Button } from '@ui-sdk/solid/button'
import { useShortcut, useShortcutHint } from '@ui-sdk/solid/shortcuts'
import {
  createEffect,
  createSignal,
  lazy,
  Loading,
  onSettled,
  Show,
  untrack,
} from 'solid-js'
import { followLook, look } from '../data/look'
import { remember } from '../data/pins'
import { session } from '../data/session'
import { onScreen } from '../kit/on-screen'
import { listenForKeys } from './keys'

const loadPalette = () => import('./palette')
const Palette = lazy(loadPalette)
const KeysHelp = lazy(() => import('./keys-help'))

export function Search() {
  const navigate = useNavigate()
  const location = useLocation()
  const [wanted, setWanted] = createSignal(false)
  const [open, setOpen] = createSignal(false)
  const [help, setHelp] = createSignal(false)
  const [helped, setHelped] = createSignal(false)
  const show = () => {
    setWanted(true)
    setOpen(true)
  }
  const showKeys = () => {
    setHelped(true)
    setHelp(true)
  }
  useShortcut('mod+k', show, { description: 'Search' })
  const hint = useShortcutHint('mod+k')
  onSettled(() => {
    const stops = [
      followLook(),
      listenForKeys({
        on: () => look().keys,
        role: () => session().role,
        go: navigate,
        find: show,
        help: showKeys,
      }),
    ]
    // Nothing on this page waits for it, so it does not compete with one.
    const ahead = setTimeout(() => void loadPalette(), 2000)
    return () => {
      clearTimeout(ahead)
      for (const stop of stops) stop()
    }
  })
  // The things a person opened, for the top of the command bar.
  createEffect(
    () => {
      const page = onScreen()
      if (!page?.thing) return undefined
      return page.name === page.title
        ? page.title
        : `${page.name} ${page.title}`
    },
    (title) => {
      if (title === undefined) return
      untrack(() =>
        remember({ title, href: location.pathname, of: onScreen()?.app }),
      )
    },
  )
  return (
    <>
      <Button
        class="find"
        aria-keyshortcuts={hint.ariaKeyshortcuts()}
        onPointerEnter={() => void loadPalette()}
        onClick={show}
      >
        <span>Search</span>
        <span>{hint.text()}</span>
      </Button>
      <Show when={wanted()}>
        <Loading>
          <Palette open={open()} onOpenChange={setOpen} onKeys={showKeys} />
        </Loading>
      </Show>
      <Show when={helped()}>
        <Loading>
          <KeysHelp open={help()} onOpenChange={setHelp} />
        </Loading>
      </Show>
    </>
  )
}
