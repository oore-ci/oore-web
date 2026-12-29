// The search button, and the keys that go with it. It opens with a click, with Cmd or
// Ctrl + K, or when a page asks. The command bar itself loads on first use, and
// is on its way as soon as the pointer reaches the button.
import { useLocation, useNavigate } from '@solidjs/router'
import { Button } from '@ui-sdk/solid/button'
import { useShortcut, useShortcutHint } from '@ui-sdk/solid/shortcuts'
import {
  createEffect,
  createMemo,
  createSignal,
  lazy,
  Loading,
  onSettled,
  Show,
  untrack,
} from 'solid-js'
import { asked, keysAsked, openFind, type Asked } from '../data/find-open'
import { followLook, look } from '../data/look'
import { flipPin, remember } from '../data/pins'
import { session } from '../data/session'
import { Icon } from '../kit/icon'
import { onScreen } from '../kit/on-screen'
import { listenForKeys } from './keys'
import { pinnable } from './pinnable'

const loadPalette = () => import('./palette')
const Palette = lazy(loadPalette)
const RunOne = lazy(() => import('./run-one'))
const KeysHelp = lazy(() => import('./keys-help'))

export function Search() {
  const navigate = useNavigate()
  const location = useLocation()
  const [wanted, setWanted] = createSignal(false)
  const [open, setOpen] = createSignal(false)
  const [help, setHelp] = createSignal(false)
  const [helped, setHelped] = createSignal(false)
  const [run, setRun] = createSignal<Asked>()
  const openBar = () => {
    setWanted(true)
    setOpen(true)
  }
  createEffect(asked, (ask) => {
    if (!ask) return
    if (ask.runs) setRun(ask)
    else openBar()
  })
  const find = () => openFind()
  const showKeys = () => {
    setHelped(true)
    setHelp(true)
  }
  createEffect(keysAsked, (ask) => {
    if (ask) showKeys()
  })
  const pinHere = () => {
    const place = untrack(() => pinnable(onScreen(), location.pathname))
    if (place) flipPin(place)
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
        pin: pinHere,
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
  // The things a person opened, for the top of the command bar. A page's app
  // may be known later than its name.
  const opened = createMemo(() => {
    const page = onScreen()
    if (!page?.thing) return undefined
    return page.title.includes(page.name)
      ? page.title
      : `${page.name} ${page.title}`
  })
  createEffect(
    () => [opened(), onScreen()?.app, onScreen()?.appId] as const,
    ([title, of, app]) => {
      if (title === undefined) return
      untrack(() => remember({ title, href: location.pathname, of, app }))
    },
  )
  return (
    <>
      <Button
        class="btn find"
        aria-keyshortcuts={hint.ariaKeyshortcuts()}
        aria-label="Search"
        onPointerEnter={() => void loadPalette()}
        onClick={find}
      >
        <Icon name="search" />
        <span>Search</span>
        <kbd class="key" aria-hidden="true">
          {hint.text()}
        </kbd>
      </Button>
      <Show when={wanted()}>
        <Loading>
          <Palette
            open={open()}
            words={asked()?.words ?? ''}
            onOpenChange={setOpen}
            onKeys={showKeys}
          />
        </Loading>
      </Show>
      <Show when={run()}>
        {(ask) => (
          <Loading>
            <RunOne asked={ask()} onMany={openBar} />
          </Loading>
        )}
      </Show>
      <Show when={helped()}>
        <Loading>
          <KeysHelp open={help()} onOpenChange={setHelp} />
        </Loading>
      </Show>
    </>
  )
}
