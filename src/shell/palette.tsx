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
import { useShortcutHint } from '@ui-sdk/solid/shortcuts'
import { createMemo, createSignal, For, Show, untrack } from 'solid-js'
import {
  best,
  filled,
  near,
  share,
  type Found,
  type FoundGroup,
} from '../data/find'
import { links } from '../data/links'
import { look, setLook, setTheme, theme } from '../data/look'
import { THEME_CHOICES } from '../data/look-choices'
import { useNarrow } from '../data/narrow'
import { isPinned, PIN, pin, recents, UNPIN, unpin } from '../data/pins'
import { session } from '../data/session'
import { useFind } from '../data/use-find'
import { Key } from '../kit/button'
import { Cover } from '../kit/cover'
import { Face } from '../kit/face'
import { State } from '../kit/state'
import { onScreen } from '../kit/on-screen'
import { ADD_APP, namesOf, partsFor, verbsFor } from './find-places'
import { placesFor, settingsFor, wallFor } from './places'

/** Rows of one kind before the next kind gets its turn. */
const MOST = 6
const MOST_BUILDS = 8
const MOST_RECENT = 5
const MOST_RUNS = 12
/** Rows in all while something is typed: more than that is not read. */
const MOST_ROWS = 12
const MOST_ROWS_PHONE = 8
const RUN = /^run\s/i

/** One entry per id; the first wins. */
function once(items: ReadonlyArray<Found>): Array<Found> {
  const seen = new Set<string>()
  return items.filter((item) => !seen.has(item.id) && seen.add(item.id))
}

/** Whether a word typed is the start of what the item does: "ha" for Halt. */
const says = (act: Found, asked: ReadonlyArray<string>): boolean =>
  asked.some(
    (word) =>
      word.length > 1 &&
      (act.title.toLowerCase().startsWith(word) || act.also?.startsWith(word)),
  )

function useCommands(typed: () => string, onKeys: () => void) {
  const location = useLocation()
  const found = useFind(typed)
  const narrow = useNarrow()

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
          names: 'mode appearance',
          also: 'colour color',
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
    const named = (place: { title: string; href: string }) => ({
      id: `place:${place.href}`,
      ...place,
      names: namesOf(place.href),
    })
    return [
      ...placesFor(role).map(named),
      named({ title: 'Account', href: '/account' }),
      ...wallFor(role).map(named),
      ...settingsFor(role).map((place) => ({
        ...named(place),
        of: 'Settings',
      })),
    ]
  })
  const verbs = createMemo(() => verbsFor(session().role))
  const parts = createMemo(() => partsFor(session().role))
  const been = createMemo((): Array<Found> =>
    recents()
      .filter((place) => place.href !== location.pathname)
      .slice(0, MOST_RECENT)
      .map((place) => ({
        id: `recent:${place.href}`,
        ...place,
        // An app is not said to be its own.
        of: place.of === place.title ? undefined : place.of,
      })),
  )

  /** What the Run button asks for: what can be built, and only that. */
  const runs = (query: string): Array<FoundGroup> | undefined => {
    if (query.trim().toLowerCase() !== 'run') {
      const items = best([...found.runs(), ...found.runAny()], query, MOST_RUNS)
      return items.length > 0 ? [{ title: 'Run build', items }] : undefined
    }
    if (found.runs().length > 0) {
      const items = found.runs().slice(0, MOST_RUNS)
      return [{ title: 'Run build', items }]
    }
    if (found.standing() !== 'here') return []
    return filled([
      {
        title: 'No app to build yet',
        items: verbs().filter((verb) => verb.id === ADD_APP),
      },
    ])
  }

  const groups = createMemo((): Array<FoundGroup> => {
    const query = typed()
    if (!query.trim()) {
      return filled([
        {
          title: onScreen()?.name ?? 'This page',
          // Its heading says whose they are.
          items: here().map((act) => ({ ...act, of: undefined })),
        },
        { title: 'Recent', items: been() },
        { title: 'Go to', items: places().filter((place) => !place.of) },
        { title: 'Oore', items: settle() },
      ])
    }
    // The Run button opens the bar on "Run ": then it is only about that.
    if (RUN.test(query)) {
      const only = runs(query)
      if (only) return only
    }
    const most = narrow() ? MOST_ROWS_PHONE : MOST_ROWS
    const asked = query.toLowerCase().split(' ')
    const offers = [
      ...verbs(),
      // A release's acts are offered to who says what to do, not to who
      // looks for the release.
      ...found.releaseActs().filter((act) => says(act, asked)),
    ]
    const matched = share(
      [
        { title: 'This page', items: best(here(), query, MOST) },
        { title: 'Apps', items: best(found.apps(), query, MOST) },
        { title: 'Do', items: best(offers, query, MOST) },
        {
          title: 'Go to',
          items: best([...places(), ...parts()], query, MOST_ROWS),
        },
        { title: 'People', items: best(found.people(), query, MOST) },
        { title: 'Runners', items: best(found.machines(), query, MOST) },
        { title: 'Releases', items: best(found.releases(), query, MOST) },
        { title: 'Run build', items: best(found.runs(), query, MOST) },
        { title: 'Pipelines', items: best(found.pipelines(), query, MOST) },
        { title: 'Oore', items: best(settle(), query, MOST) },
        { title: 'Builds', items: best(found.builds(), query, MOST_BUILDS) },
      ],
      query,
      most,
    )
    // What the daemon matched is kept whatever words it matched on. It comes
    // later than the rest, so it goes under what is there: nothing a hand is
    // on its way to moves.
    const listed = new Set(
      matched.flatMap((group) => group.items.map((item) => item.id)),
    )
    const more = once(found.askedBuilds())
      .filter((item) => !listed.has(item.id))
      .slice(0, Math.max(0, most - listed.size))
    if (matched.length > 0) {
      const builds = matched.some((group) => group.title === 'Builds')
      return filled([
        ...matched,
        { title: builds ? 'More builds' : 'Builds', items: more },
      ])
    }
    const wantsRun = RUN.test(query)
    const words = query.replace(RUN, '').trim()
    const close = near(
      wantsRun
        ? [...found.runs(), ...found.runAny()]
        : [
            ...here(),
            ...found.apps(),
            ...verbs(),
            ...places(),
            ...parts(),
            ...found.people(),
            ...found.machines(),
            ...found.pipelines(),
            ...settle(),
          ],
      words,
      MOST,
    )
    return filled([
      { title: `Close to “${words}”`, items: close },
      { title: 'Builds', items: more },
      {
        title: 'Look further',
        items: [
          {
            id: 'every-build',
            title: `Search every build for “${words}”`,
            href: links.buildsLike(words),
          },
        ],
      },
    ])
  })
  return { groups, standing: found.standing }
}

/** Pressed the way that opens a link in a tab of its own. */
const isAside = (event: Event | undefined): boolean =>
  (event instanceof KeyboardEvent || event instanceof MouseEvent) &&
  (event.metaKey || event.ctrlKey)

const BY_HAND = new Set(['list-navigation', 'item-hover'])

const EMPTY = {
  here: 'Nothing found',
  coming: 'Loading',
  failed: 'Apps did not load',
}

function Bar(props: {
  words: string
  /** Closes the bar, and then does what was chosen. */
  onDone: (then?: () => void) => void
  onKeys: () => void
}) {
  const navigate = useNavigate()
  const newTab = useShortcutHint('mod+enter')
  // What the button that opened it already typed: "Run ".
  const [typed, setTyped] = createSignal(untrack(() => props.words))
  const { groups, standing } = useCommands(typed, () => props.onKeys())
  // Enter takes the best answer to what is typed, also when it arrives later,
  // until a hand marks another.
  const [moved, setMoved] = createSignal<string | null>(null)
  const marked = createMemo(() => {
    const ids = groups().flatMap((group) => group.items.map((item) => item.id))
    const by = moved()
    return by !== null && ids.includes(by) ? by : (ids[0] ?? null)
  })
  return (
    <Command
      filter={false}
      value={marked()}
      onValueChange={(value, { reason }) => {
        if (BY_HAND.has(reason)) setMoved(value)
      }}
      query={typed()}
      onQueryChange={(query) => {
        setMoved(null)
        setTyped(query)
      }}
      onAction={(id, { event }) => {
        const chosen = groups()
          .flatMap((group) => group.items)
          .find((item) => item.id === id)
        if (!chosen) return
        const { href } = chosen
        if (href && isAside(event)) {
          window.open(href, '_blank', 'noopener')
          props.onDone()
        } else props.onDone(() => (href ? navigate(href) : chosen.run?.()))
      }}
    >
      <CommandInput
        aria-label="Find or do anything"
        placeholder="Find or do anything"
      />
      <CommandEmpty>{EMPTY[standing()]}</CommandEmpty>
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
                    <Show when={item().face}>
                      {(name) => <Face name={name()} />}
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
          <Key of={newTab.text()} /> new tab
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
  // What was chosen may open a sheet. The bar has to be gone by then: it gives
  // the page back only once, and to whoever is on top.
  let then: (() => void) | undefined
  return (
    <Dialog
      open={props.open}
      onOpenChange={(next) => props.onOpenChange(next)}
      onOpenChangeComplete={(open) => {
        if (open) return
        const act = then
        then = undefined
        act?.()
      }}
    >
      <DialogBackdrop />
      <DialogContent>
        <DialogTitle class="sr">Find or do anything</DialogTitle>
        {/* Another opening starts with an empty line and fresh commands. */}
        <Show when={props.open}>
          <Bar
            words={props.words}
            onDone={(next) => {
              then = next
              props.onOpenChange(false)
            }}
            onKeys={() => props.onKeys()}
          />
        </Show>
      </DialogContent>
    </Dialog>
  )
}
