// The frame's two buttons, Find and Run build, and the keys that go with them.
// Find opens with a click or with Cmd or Ctrl + K. The command bar itself loads on first use,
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
import { can } from '../data/permissions'
import { session } from '../data/session'
import { Icon } from '../kit/icon'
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
  const [asked, setAsked] = createSignal('')
  const show = (words = '') => {
    setAsked(words)
    setWanted(true)
    setOpen(true)
  }
  const find = () => show()
  const runs = () => can(session().role, 'builds:write')
  const showKeys = () => {
    setHelped(true)
    setHelp(true)
  }
  useShortcut('mod+k', find, { description: 'Find or do' })
  const hint = useShortcutHint('mod+k')
  onSettled(() => {
    const stops = [
      followLook(),
      listenForKeys({
        on: () => look().keys,
        role: () => session().role,
        go: navigate,
        find,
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
        aria-label="Find or do"
        onClick={find}
      >
        <Icon name="search" />
        <span>Find</span>
        <kbd class="key" aria-hidden="true">
          {hint.text()}
        </kbd>
      </Button>
      <Show when={runs()}>
        <Button
          class="btn icon run"
          aria-label="Run build"
          title="Run build"
          onPointerEnter={() => void loadPalette()}
          onClick={() => show('Run ')}
        >
          <Icon name="play" />
        </Button>
      </Show>
      <Show when={wanted()}>
        <Loading>
          <Palette
            open={open()}
            words={asked()}
            onOpenChange={setOpen}
            onKeys={showKeys}
          />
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
