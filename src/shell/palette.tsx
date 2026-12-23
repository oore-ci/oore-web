// Loaded on first use: the command bar. What the open page can do comes
// first, then where you were, then every place and thing by name.
import { useLocation, useNavigate } from '@solidjs/router'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandList,
} from '@ui-sdk/solid/command'
import {
  Dialog,
  DialogBackdrop,
  DialogContent,
  DialogTitle,
} from '@ui-sdk/solid/dialog'
import { createMemo, createSignal, For, onFlush, Show, untrack } from 'solid-js'
import { best, filled, fit, type Found, type FoundGroup } from '../data/find'
import { look, setLook, setTheme, theme } from '../data/look'
import { THEME_CHOICES } from '../data/look-choices'
import { isPinned, PIN, pin, recents, UNPIN, unpin } from '../data/pins'
import { session } from '../data/session'
import { useFind } from '../data/use-find'
import { Key } from '../kit/button'
import { Cover } from '../kit/cover'
import { State } from '../kit/state'
import { besidePage } from '../kit/beside-page'
import { onScreen } from '../kit/on-screen'
import { placesFor, settingsFor, wallFor } from './places'

/** Rows of one kind before the next kind gets its turn. */
const MOST = 6
const MOST_BUILDS = 8
const MOST_RECENT = 5
const RUN = /^run\s/i

/** One entry per id; the first wins. */
function once(items: ReadonlyArray<Found>): Array<Found> {
  const seen = new Set<string>()
  return items.filter((item) => !seen.has(item.id) && seen.add(item.id))
}

function useCommands(typed: () => string, onKeys: () => void) {
  const location = useLocation()
  const found = useFind(typed)

  const here = createMemo((): Array<Found> => {
    const page = onScreen()
    if (!page) return []
    return page.acts().map((act, index) => ({
      id: `act:${index}:${act.title}`,
      title: act.title,
      of: page.name,
      href: act.href,
      run: act.run,
    }))
  })
  const list = createMemo((): Array<Found> => {
    const beside = besidePage()
    return (beside?.acts ?? []).map((act) => ({
      id: `list:${act.title}`,
      title: act.title,
      of: beside?.name,
      run: act.run,
    }))
  })
  const settle = createMemo((): Array<Found> => {
    const page = onScreen()
    const href = location.pathname
    const has = page
      ?.acts()
      .some((act) => act.title === PIN || act.title === UNPIN)
    // A page that can be pinned from its own menu has it at the top already.
    const pinning: Array<Found> =
      !page || has
        ? []
        : [
            {
              id: 'pin',
              title: isPinned(href) ? UNPIN : PIN,
              also: 'favourite',
              run: () =>
                isPinned(href)
                  ? unpin(href)
                  : pin({ title: page.name, href, of: page.app }),
            },
          ]
    const compact = look().density === 'compact'
    const clock = look().times === 'clock'
    return [
      ...pinning,
      ...THEME_CHOICES.filter((choice) => choice.id !== theme()).map(
        (choice) => ({
          id: `theme:${choice.id}`,
          title: `${choice.title} theme`,
          also: 'appearance colour mode',
          run: () => setTheme(choice.id),
        }),
      ),
      {
        id: 'density',
        title: compact ? 'Comfortable rows' : 'Compact rows',
        also: 'density appearance',
        run: () => setLook({ density: compact ? 'comfortable' : 'compact' }),
      },
      {
        id: 'times',
        title: clock ? 'Show how long ago' : 'Show clock times',
        also: 'time format appearance',
        run: () => setLook({ times: clock ? 'relative' : 'clock' }),
      },
      {
        id: 'keys',
        title: 'Keyboard shortcuts',
        also: 'keys help',
        run: onKeys,
      },
    ]
  })
  const places = createMemo((): Array<Found> => {
    const role = session().role
    return [
      ...placesFor(role).map((place) => ({
        id: `place:${place.href}`,
        ...place,
      })),
      { id: 'place:account', title: 'Account', href: '/account' },
      ...wallFor(role).map((place) => ({
        id: 'place:wall',
        ...place,
        also: 'office screen tv',
      })),
      ...settingsFor(role).map((place) => ({
        id: `place:${place.href}`,
        ...place,
        of: 'Settings',
      })),
    ]
  })
  const been = createMemo((): Array<Found> =>
    recents()
      .filter((place) => place.href !== location.pathname)
      .slice(0, MOST_RECENT)
      .map((place) => ({ id: `recent:${place.href}`, ...place })),
  )

  const groups = createMemo((): Array<FoundGroup> => {
    const query = typed()
    if (!query.trim()) {
      return filled([
        { title: onScreen()?.name ?? 'This page', items: here() },
        { title: besidePage()?.name ?? 'This list', items: list() },
        { title: 'Recent', items: been() },
        { title: 'Go to', items: places().filter((place) => !place.of) },
        { title: 'Oore', items: settle() },
      ])
    }
    // The Run button opens the bar on "Run ": then it is only about that.
    const runs = found.runs().filter((item) => fit(item, query) > 0)
    if (RUN.test(query) && runs.length > 0) {
      return [{ title: 'Run build', items: runs }]
    }
    // What the daemon matched is kept whatever words it matched on.
    const builds = once([
      ...best(found.builds(), query, MOST_BUILDS),
      ...found.askedBuilds(),
    ]).slice(0, MOST_BUILDS)
    const matched = [
      { title: 'This page', items: best([...here(), ...list()], query, MOST) },
      { title: 'Run build', items: best(found.runs(), query, MOST) },
      { title: 'Apps', items: best(found.apps(), query, MOST) },
      { title: 'Pipelines', items: best(found.pipelines(), query, MOST) },
      { title: 'Builds', items: builds },
      { title: 'Releases', items: best(found.releases(), query, MOST) },
      { title: 'Machines', items: best(found.machines(), query, MOST) },
      { title: 'Go to', items: best(places(), query, MOST) },
      { title: 'Oore', items: best(settle(), query, MOST) },
    ]
    // The kind whose best row fits best leads, so Enter takes it.
    const lead = (group: FoundGroup) =>
      Math.max(0, ...group.items.map((item) => fit(item, query)))
    return filled(matched).toSorted((a, b) => lead(b) - lead(a))
  })
  return groups
}

function Bar(props: { words: string; onDone: () => void; onKeys: () => void }) {
  const navigate = useNavigate()
  // What the button that opened it already typed: "Run ".
  const [typed, setTyped] = createSignal(untrack(() => props.words))
  const groups = useCommands(typed, () => props.onKeys())
  return (
    <Command
      filter={false}
      query={typed()}
      onQueryChange={(query) => setTyped(query)}
      onAction={(id) => {
        const chosen = groups()
          .flatMap((group) => group.items)
          .find((item) => item.id === id)
        if (!chosen) return
        onFlush(() => props.onDone())
        if (chosen.href) navigate(chosen.href)
        else chosen.run?.()
      }}
    >
      <CommandInput
        aria-label="Find or do anything"
        placeholder="Find or do anything"
      />
      <CommandEmpty>Nothing found</CommandEmpty>
      <CommandList>
        <For each={groups()} keyed={(group) => group.title}>
          {(group) => (
            <CommandGroup>
              <CommandGroupLabel>{group().title}</CommandGroupLabel>
              <For each={group().items} keyed={(item) => item.id}>
                {(item) => (
                  <CommandItem value={item().id} label={item().title}>
                    <Show when={item().app}>
                      {(app) => <Cover app={app()} />}
                    </Show>
                    <Show when={item().is}>
                      {(state) => <State is={state()} />}
                    </Show>
                    <span>{item().title}</span>
                    <Show when={item().of}>
                      <span class="m">{item().of}</span>
                    </Show>
                  </CommandItem>
                )}
              </For>
            </CommandGroup>
          )}
        </For>
      </CommandList>
      <div class="command-foot" aria-hidden="true">
        <span>
          <Key of="↑" />
          <Key of="↓" /> move
        </span>
        <span>
          <Key of="↵" /> open
        </span>
        <span>
          <Key of="Esc" /> close
        </span>
      </div>
    </Command>
  )
}

export default function Palette(props: {
  open: boolean
  /** What stands in the line when it opens. */
  words: string
  onOpenChange: (open: boolean) => void
  onKeys: () => void
}) {
  return (
    <Dialog open={props.open} onOpenChange={(next) => props.onOpenChange(next)}>
      <DialogBackdrop />
      <DialogContent>
        <DialogTitle class="sr">Find or do anything</DialogTitle>
        {/* Another opening starts with an empty line and fresh commands. */}
        <Show when={props.open}>
          <Bar
            words={props.words}
            onDone={() => props.onOpenChange(false)}
            onKeys={() => props.onKeys()}
          />
        </Show>
      </DialogContent>
    </Dialog>
  )
}
