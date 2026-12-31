// Pure Solid 2.0 screen hooks with no UI kit (.tsx) dependencies so unit
// tests can import and verify them directly under Bun's browser condition.
import { useSearchParams } from '@solidjs/router'
import {
  createEffect,
  createSignal,
  onCleanup,
  onFlush,
  untrack,
} from 'solid-js'
import { refusal } from '../data/refusal'
import type { Act } from '../kit'

export interface SheetResettable {
  reset: () => void
}

export interface SheetMutationState {
  isError: boolean
  error: Error | null
}

/** What a table was narrowed to in one tab says nothing about the next. */
const NARROWED = {
  q: undefined,
  sort: undefined,
  rows: undefined,
  show: undefined,
  platform: undefined,
  store: undefined,
}

/** The tab an address asks for, or the first where this page has no such tab. */
export const offered = (
  tabs: ReadonlyArray<{ id: string }>,
  wanted: string,
): string =>
  tabs.some(({ id }) => id === wanted) ? wanted : (tabs[0]?.id ?? wanted)

/** Keeps an active tab synchronized with a URL search parameter. */
export function useTabParam<TabId extends string>(
  valid: ReadonlyArray<TabId>,
  fallback: TabId,
  key = 'tab',
  aliases?: ReadonlyArray<readonly [string, TabId]>,
): [() => TabId, (next: string) => void] {
  const [search, setSearch] = useSearchParams()
  const current = (): TabId => {
    const raw = search[key]
    const wanted = Array.isArray(raw) ? raw[0] : raw
    if (wanted && aliases) {
      const aliased = aliases.find(([from]) => from === wanted)?.[1]
      if (aliased) return aliased
    }
    return valid.find((id) => id === wanted) ?? fallback
  }
  const pick = (next: string) => {
    const chosen = valid.find((id) => id === next)
    if (!chosen) return
    const told = { [key]: chosen === fallback ? undefined : chosen }
    onFlush(() => setSearch(key === 'tab' ? { ...NARROWED, ...told } : told))
  }
  return [current, pick]
}

/**
 * Opens a sheet for an address that asks for it, as the command bar does
 * with "?add=1". It is asked once: a reload does not open the sheet again.
 */
export function useAskedToAdd(open: () => void, what = '1') {
  const [search, setSearch] = useSearchParams()
  let asked = false
  createEffect(
    () => search.add === what,
    (asks) => {
      // The address is put right first. A sheet that opens while the router
      // still moves is opened twice, and leaves the page shut behind it.
      if (asks) setSearch({ add: undefined }, { replace: true })
      else if (asked) open()
      asked = asks
    },
  )
}

/**
 * Manages a Sheet's local draft, client validation error and mutation error
 * resets across opens, and releases closing writes on flush before navigating.
 */
export function useSheetDraft<Draft>(
  ...mutations: ReadonlyArray<SheetResettable>
) {
  const [draft, setDraft] = createSignal<Draft>()
  const [isOpen, setOpen] = createSignal(false)
  /** The field the problem is about, when it is about one. */
  const [wrongField, setWrongField] = createSignal<keyof Draft>()

  const [wrongSays, setWrong] = createSignal<string>()
  const clear = () => {
    setWrongField(undefined)
    setWrong(undefined)
  }
  const open = (initial: Draft) => {
    for (const mutation of mutations) mutation.reset()
    clear()
    setDraft(() => initial)
    setOpen(true)
  }
  const patch = (next: Partial<Draft>) => {
    clear()
    setDraft((now) => (now ? { ...now, ...next } : now))
  }
  const field = <Key extends keyof Draft>(key: Key) => {
    return (value: Draft[Key]) => {
      clear()
      setDraft((now) => (now ? { ...now, [key]: value } : now))
    }
  }
  /** The draft stays while the sheet slides out, so it never empties. */
  const close = () => {
    clear()
    setOpen(false)
  }
  /** Says what is wrong at its own field, and that nothing was sent. */
  const refuse = (key: keyof Draft, says: string) => {
    setWrongField(() => key)
    setWrong(says)
  }
  /** Refuses what a rule in `src/data` found, and says whether it did. */
  const stopped = (
    found: readonly [key: keyof Draft, says: string] | undefined,
  ): boolean => {
    if (found) refuse(...found)
    return found !== undefined
  }
  const wrong = (key: keyof Draft): string | undefined =>
    wrongField() === key ? wrongSays() : undefined
  const closeAnd = (after: () => void) => {
    onFlush(close)
    after()
  }
  const submit = async <Result>(
    send: () => Promise<Result>,
    after?: (result: Result) => void,
  ): Promise<boolean> => {
    try {
      const result = await send()
      close()
      after?.(result)
      return true
    } catch {
      // The sheet stays open and displays the mutation's refusal.
      return false
    }
  }
  const error = (
    asked?: SheetMutationState,
    fallback = 'Could not save',
  ): string | undefined =>
    asked?.isError ? refusal(asked.error, fallback) : undefined

  return {
    draft,
    isOpen,
    open,
    patch,
    field,
    refuse,
    stopped,
    wrong,
    close,
    closeAnd,
    submit,
    error,
  }
}

const alike = <Value>(one: Value, other: Value): boolean =>
  one === other ||
  (Array.isArray(one) &&
    Array.isArray(other) &&
    one.length === other.length &&
    one.every((item, at) => item === other[at]))

/**
 * Holds unsaved edits layered over a reactive baseline using updater writes so
 * multiple updates in one frame never drop earlier fields. Only the fields a
 * person changed are held: the others keep following the baseline, so what a
 * colleague saves meanwhile is neither counted as a change nor put back.
 *
 * `together` names fields that mean nothing apart, such as a provider and its
 * key: changing one holds them all, as they were on the screen.
 */
export function useUnsavedDraft<Draft extends object>(
  before: () => Draft,
  together: ReadonlyArray<keyof Draft> = [],
) {
  const [typed, setTyped] = createSignal<Partial<Draft>>()
  const now = (): Draft => ({ ...before(), ...typed() })
  const patch = (next: Partial<Draft>) => {
    setTyped((held) => {
      const was = untrack(before)
      const shown: Draft = { ...was, ...held, ...next }
      const same = (key: keyof Draft) => alike(shown[key], was[key])
      // Typed back to what it was, a field is no change of this person's.
      const apart = !together.every(same)
      const kept: Partial<Draft> = {}
      for (const key in shown) {
        if (together.includes(key) ? apart : !same(key)) kept[key] = shown[key]
      }
      return kept
    })
  }
  const set =
    <Key extends keyof Draft>(key: Key) =>
    (value: Draft[Key]) => {
      const next: Partial<Draft> = {}
      next[key] = value
      patch(next)
    }
  const discard = () => setTyped(undefined)
  return { now, set, patch, discard }
}

/**
 * Tracks loaded page count for incrementally expanded lists. With a `key` the
 * address carries it, so Back finds the list as long as it was left.
 */
export function usePagedList(resetKey?: () => string, key?: string) {
  const [search, setSearch] = key ? useSearchParams() : []
  let first = true
  const [pages, setPages] = createSignal(() => {
    resetKey?.()
    const asked = first && key ? Number(untrack(() => search?.[key])) : 1
    first = false
    return Number.isInteger(asked) && asked > 1 ? asked : 1
  })
  const more = () => setPages((count) => count + 1)
  if (key) {
    createEffect(
      pages,
      (count) =>
        setSearch?.(
          { [key]: count > 1 ? count : undefined },
          { replace: true },
        ),
      { defer: true },
    )
  }
  return { pages, more }
}

/** The first of a list, and what shows the rest: "4 more". */
export function useFolded<Item>(
  all: () => ReadonlyArray<Item>,
  first: (all: ReadonlyArray<Item>) => ReadonlyArray<Item>,
  /** What the rest is called: "4 older versions". */
  called = (left: number) => `${left} more`,
) {
  const [every, setEvery] = createSignal(false)
  const shown = () => (every() ? all() : first(all()))
  const rest = (): Act | undefined => {
    const left = all().length - shown().length
    return left > 0
      ? { verb: called(left), onAct: () => void setEvery(true) }
      : undefined
  }
  return { shown, rest }
}

/** Long enough that a word is asked for once, not a letter at a time. */
const SETTLES_MS = 250

/** Words typed to look for, and the same once the typing rests. */
export function useWords(
  before: () => string,
  settled?: (words: string) => void,
) {
  const [typed, setTyped] = createSignal(() => before())
  const [words, setWords] = createSignal(() => before())
  let timer: ReturnType<typeof setTimeout> | undefined
  onCleanup(() => clearTimeout(timer))
  const type = (next: string) => {
    setTyped(next)
    clearTimeout(timer)
    timer = setTimeout(() => {
      setWords(next.trim())
      settled?.(next.trim())
    }, SETTLES_MS)
  }
  return { typed, words, type }
}
