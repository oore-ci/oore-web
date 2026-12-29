// Kit: Log. The one filled block a page has: a bar of tools over its lines.
import { Button as Fold } from '@ui-sdk/solid/button'
import { Input } from '@ui-sdk/solid/input'
import {
  createScrollAreaController,
  ScrollArea,
  ScrollAreaContent,
  ScrollAreaScrollbar,
  ScrollAreaScrollToEnd,
  ScrollAreaThumb,
  ScrollAreaViewport,
} from '@ui-sdk/solid/scroll-area'
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  onSettled,
  Show,
  untrack,
} from 'solid-js'
import { copyText } from '../data/files'
import { keep, kept } from '../data/look'
import { Button } from './button'
import { Tokens } from './code'
import { Icon } from './icon'
import { useOverlays } from './overlays'
import { State, type StateName } from './state'
import { Toggle } from './toggle'

export interface LogLine {
  n: number
  /** Clock time, shown when the reader turns timestamps on. */
  at?: string
  text: string
  kind?: 'cmd' | 'err' | 'dim'
}

/** Lines kept above the first error when the start of a long log is folded. */
const CONTEXT = 6
/**
 * A log is drawn in blocks of this many lines, and only the blocks near the
 * part being read hold their lines, so a log of any length opens at once.
 */
const BLOCK = 200
/**
 * A finished log this short is read whole: it wraps, and has nothing to
 * find in.
 */
const BRIEF = 12
/** How far outside the visible part a block is already drawn. */
const AHEAD = '600px'
/** A line's height and a letter's width in pixels, as the sheet draws them. */
const LINE = 20
const LETTER = 7.2
/** What a line leaves empty at its end. */
const EDGE = 16
const LIVE_DIGITS = 4
/** How long a line that is far away may take to be drawn, in milliseconds. */
const PATIENCE = 4000
const WRAP_KEY = 'oore_log_wrap'
/** What a reader does to go elsewhere. */
const ACTS = ['wheel', 'touchmove', 'pointerdown', 'keydown'] as const

/** Lines somebody points at: in the address, or with the pointer. */
export interface LogMark {
  line: number
  /** The last one, when there is more than one. */
  to?: number
}

function sameBlock(
  prior: Array<LogLine> | undefined,
  lines: Array<LogLine>,
  start: number,
): boolean {
  if (!prior || prior.length !== BLOCK || start + BLOCK > lines.length) {
    return false
  }
  for (let i = 0; i < BLOCK; i += 1) {
    const a = prior[i]
    const b = lines[start + i]
    if (
      a.n !== b.n ||
      a.text !== b.text ||
      a.at !== b.at ||
      a.kind !== b.kind
    ) {
      return false
    }
  }
  return true
}

function HighlightText(props: { text: string; find: string }) {
  const parts = createMemo(() => {
    const find = props.find
    if (!find) return [props.text]
    const out: Array<string> = []
    const lower = props.text.toLowerCase()
    let at = 0
    for (
      let hit = lower.indexOf(find);
      hit !== -1;
      hit = lower.indexOf(find, at)
    ) {
      out.push(
        props.text.slice(at, hit),
        props.text.slice(hit, hit + find.length),
      )
      at = hit + find.length
    }
    out.push(props.text.slice(at))
    return out
  })
  return (
    <span>
      <For each={parts()} keyed={false}>
        {(part, index) => (
          <Show when={index % 2 === 1} fallback={part()}>
            <mark>{part()}</mark>
          </Show>
        )}
      </For>
    </span>
  )
}

function Text(props: { text: string; find: string; command: boolean }) {
  return (
    <Show
      when={props.find}
      fallback={
        <span>
          <Show when={props.command} fallback={props.text}>
            <Tokens text={props.text} lang="sh" />
          </Show>
        </span>
      }
    >
      <HighlightText text={props.text} find={props.find} />
    </Show>
  )
}

function Block(props: {
  lines: Array<LogLine>
  find: string
  marks: (n: number) => boolean
  /** Rows it takes while it is not drawn. */
  rows: number
  lineHref?: (n: number) => string
  onPick: (event: MouseEvent, n: number) => void
  observe: (
    element: HTMLDivElement,
    onNear: (near: boolean) => void,
  ) => () => void
}) {
  const [place, setPlace] = createSignal<HTMLDivElement>()
  const [near, setNear] = createSignal(false)
  createEffect(place, (element) => {
    if (!element) return undefined
    return props.observe(element, setNear)
  })
  return (
    <div class="blk" style={{ '--lines': props.rows }} ref={setPlace}>
      <Show when={near()}>
        <For each={props.lines} keyed={(line) => line.n}>
          {(line) => (
            <div
              class={['ln', line().kind, { at: props.marks(line().n) }]}
              data-n={line().n}
            >
              <Show when={props.lineHref} fallback={<i>{line().n}</i>}>
                {(href) => (
                  <a
                    class="i"
                    href={href()(line().n)}
                    replace
                    noscroll
                    tabindex="-1"
                    onClick={(event) => props.onPick(event, line().n)}
                    aria-label={`Link to line ${line().n}`}
                  >
                    {line().n}
                  </a>
                )}
              </Show>
              <time>{line().at}</time>
              <Text
                text={line().text}
                find={props.find}
                command={line().kind === 'cmd'}
              />
            </div>
          )}
        </For>
      </Show>
    </div>
  )
}

/** The lines of a run of errors, or of what is looked for, one stop each. */
function stopsOf(lines: Array<LogLine>, needle: string): Array<number> {
  return lines.flatMap((line, index) => {
    const here = needle
      ? line.text.toLowerCase().includes(needle)
      : line.kind === 'err' && lines[index - 1]?.kind !== 'err'
    return here ? [line.n] : []
  })
}

export function Log(props: {
  /** What the log belongs to. View state resets when it changes. */
  of: string
  title: string
  state: StateName
  /** The line that explains a failure, lifted above the log. */
  cause?: string
  lines: Array<LogLine>
  /** Its lines are still on their way. */
  loading?: boolean
  live?: boolean
  /** The lines the address names. A new object goes there again. */
  at?: LogMark
  /** Where a line's own number leads, for a log that can be linked into. */
  lineHref?: (n: number) => string
  /** Puts lines in the address, as following a line's number does. */
  onMark?: (mark: LogMark) => void
  /** Somebody reads back in a live log, or has returned to its end. */
  onHold?: (held: boolean) => void
  /** Goes to where the build writes now, when that is not here. */
  onLatest?: () => void
  /** Saves the build's whole log as a file. */
  onSave?: () => void
}) {
  // Local view state resets itself when another log is shown: these are
  // signals derived from `of`, which only a change of its value resets: a
  // build that runs hands over a new object every second.
  const of = createMemo(() => props.of)
  const lines = createMemo(() => props.lines)
  const named = createMemo(() => props.at)
  const [find, setFind] = createSignal(() => (of(), ''))
  const [unfolded, setUnfolded] = createSignal(() => (of(), false))
  /** The line somebody stepped to, until the address names another. */
  const [stepped, setStepped] = createSignal<number | undefined>(
    () => (of(), named(), undefined),
  )
  const [stamps, setStamps] = createSignal(false)
  const [wrap, putWrap] = createSignal(kept(WRAP_KEY) !== 'off')
  const setWrap = (on: boolean) => {
    keep(WRAP_KEY, on ? undefined : 'off')
    putWrap(on)
  }
  const controller = createScrollAreaController()

  let watcher: IntersectionObserver | undefined
  const listeners = new WeakMap<Element, (near: boolean) => void>()
  const observe = (
    element: HTMLDivElement,
    onNear: (near: boolean) => void,
  ) => {
    watcher ??= new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          listeners.get(entry.target)?.(entry.isIntersecting)
        }
      },
      {
        root: element.closest('[data-slot="scroll-area-viewport"]'),
        rootMargin: AHEAD,
      },
    )
    listeners.set(element, onNear)
    watcher.observe(element)
    return () => {
      listeners.delete(element)
      watcher?.unobserve(element)
    }
  }

  let frame: HTMLDivElement | undefined
  let input: HTMLInputElement | undefined
  const [width, setWidth] = createSignal(0)
  onSettled(() => {
    // What stands above the log lands after it, and pushes it down.
    const page = frame?.closest('.page')
    let next = 0
    const sizes = new ResizeObserver((entries) => {
      const own = entries.find(({ target }) => target === frame)
      if (own) {
        // The width sets how tall a short log is. Setting it here would resize
        // the page in the middle of being told its size, which is an error.
        cancelAnimationFrame(next)
        next = requestAnimationFrame(() =>
          setWidth(Math.round(own.contentRect.width)),
        )
      }
      keepUp()
    })
    if (frame) sizes.observe(frame)
    if (page) sizes.observe(page)
    for (const act of ACTS) {
      document.addEventListener(act, letGo, { passive: true })
    }
    // The browser finds only what is drawn, and most of a long log is not.
    const seek = (event: KeyboardEvent) => {
      const asks =
        event.key.toLowerCase() === 'f' && (event.metaKey || event.ctrlKey)
      if (!asks || event.shiftKey || event.altKey || !input) return
      // Pressed again in the box, the browser's own search opens.
      if (document.activeElement === input) return
      if (document.querySelector('[role="dialog"]')) return
      event.preventDefault()
      input.focus()
      input.select()
    }
    document.addEventListener('keydown', seek)
    return () => {
      document.removeEventListener('keydown', seek)
      for (const act of ACTS) document.removeEventListener(act, letGo)
      sizes.disconnect()
      cancelAnimationFrame(next)
      watcher?.disconnect()
      watcher = undefined
    }
  })

  const brief = () => !props.live && !props.loading && lines().length <= BRIEF
  const wraps = () => wrap() || brief()
  const needle = createMemo(() => find().trim().toLowerCase())
  // Not every source records when a line was written.
  const timed = createMemo(() => lines().some((line) => line.at))

  // What was read as it was written does not fold away once it is over.
  const watched = createMemo((prev?: { of: string; live: boolean }) => ({
    of: of(),
    live:
      props.live === true ||
      (prev !== undefined && prev.of === of() && prev.live),
  }))
  const folded = createMemo(() => {
    if (unfolded() || needle() || watched().live) return 0
    const first = lines().findIndex((line) => line.kind === 'err')
    // A linked line above the first error must not be folded away.
    return first > CONTEXT * 2 &&
      (props.at === undefined || props.at.line > first - CONTEXT)
      ? first - CONTEXT
      : 0
  })
  const shown = createMemo(() => (folded() ? lines().slice(folded()) : lines()))
  const blocks = createMemo<Array<Array<LogLine>>>((prev) => {
    const all = shown()
    return Array.from({ length: Math.ceil(all.length / BLOCK) }, (_, at) => {
      const start = at * BLOCK
      const prior = prev?.[at]
      return prior && sameBlock(prior, all, start)
        ? prior
        : all.slice(start, start + BLOCK)
    })
  })

  /**
   * Room for the longest line number. A log that is written has room for what
   * may come: a wider number would wrap every line anew under the reader.
   */
  const digits = () =>
    Math.max(
      String(lines().at(-1)?.n ?? 0).length,
      watched().live ? LIVE_DIGITS : 2,
    )
  /** Rows a block takes: more than its lines where long ones wrap. */
  const rowsOf = (block: Array<LogLine>): number => {
    const room = width() - EDGE - 38 - digits() * LETTER
    const letters = Math.floor(room / LETTER)
    if (!wraps() || letters < 1) return block.length
    let rows = 0
    for (const line of block) {
      rows += Math.max(1, Math.ceil(line.text.length / letters))
    }
    return rows
  }

  let going = 0
  /** Shows the line that is kept in view, until the reader does anything. */
  let again: (() => void) | undefined
  const keepUp = () => again?.()
  const letGo = () => {
    again = undefined
    going += 1
  }
  /**
   * Brings a line into view. Lines far away are not drawn, so it goes to
   * where the line must be, and settles on it once it is there. A line that
   * can be seen already does not move under the eye.
   */
  const show = (n: number, then?: () => void) => {
    going += 1
    again = () => show(n, then)
    const trip = going
    let since: number | undefined
    const step = (now?: number) => {
      const view = frame?.querySelector<HTMLElement>(
        '[data-slot="scroll-area-viewport"]',
      )
      const index = untrack(shown).findIndex((line) => line.n === n)
      if (trip !== going || !view || index === -1) return
      const line = view.querySelector<HTMLElement>(`[data-n="${n}"]`)
      const block =
        view.querySelectorAll<HTMLElement>('.blk')[Math.floor(index / BLOCK)]
      const from = line ?? block
      let still = false
      if (from) {
        const top = view.getBoundingClientRect().top
        const at = from.getBoundingClientRect().top - top
        const seen = at >= LINE && at <= view.clientHeight - LINE * 3
        const was = view.scrollTop
        if (!line || !seen) {
          view.scrollTop +=
            at + (line ? 0 : (index % BLOCK) * LINE) - view.clientHeight / 3
        }
        still = line !== null && view.scrollTop === was
      }
      if (still) then?.()
      else if (now === undefined || now - (since ??= now) < PATIENCE) {
        requestAnimationFrame(step)
      }
    }
    step()
  }

  let picked = false
  let held = false
  // A memo, so that a line written meanwhile does not go there again.
  const due = createMemo(() => {
    const { at } = props
    return at && lines().length >= at.line ? at : undefined
  })
  createEffect(due, (at) => {
    if (!at) return
    // A line somebody just pointed at is where they look already.
    if (picked) {
      picked = false
      return
    }
    show(at.line, () => {
      frame?.closest('.log')?.scrollIntoView({ block: 'nearest' })
    })
  })
  // What is not drawn takes the room it is thought to need, and that changes
  // once the width is known and as the rest of the log lands.
  createEffect(() => [width(), shown()], keepUp, { defer: true })
  // Another log starts where it is worth reading: at its end while it is
  // written, at its first line otherwise.
  createEffect(
    of,
    () => {
      held = false
      if (untrack(() => props.at)) return
      letGo()
      if (untrack(() => props.live)) controller.scrollToEnd()
      else controller.scrollToStart()
    },
    { defer: true },
  )
  const scrolled = () => {
    if (!props.live || held !== controller.isSticking()) return
    held = !held
    props.onHold?.(held)
  }

  const stops = createMemo(() => stopsOf(lines(), needle()))
  const marked = () => stepped() ?? props.at?.line
  const isMarked = (n: number) => {
    const own = stepped()
    if (own !== undefined) return n === own
    const { at } = props
    return at !== undefined && n >= at.line && n <= (at.to ?? at.line)
  }
  const go = (by: 1 | -1) => {
    const all = stops()
    const now = marked()
    const next =
      by === 1
        ? (all.find((n) => n > (now ?? 0)) ?? all[0])
        : (all.findLast((n) => n < (now ?? Infinity)) ?? all.at(-1))
    if (next === undefined) return
    setStepped(next)
    show(next)
  }
  const look = (words: string) => {
    setFind(words)
    // Everything stays in its place when the search is over.
    setUnfolded(true)
    const first = stopsOf(lines(), words.trim().toLowerCase())[0]
    const looks = words.trim() !== ''
    setStepped(looks ? first : undefined)
    if (looks && first !== undefined) show(first)
  }
  const place = () => {
    const count = stops().length
    const at = stops().indexOf(marked() ?? 0) + 1
    if (needle()) {
      if (count === 0) return 'No match'
      return at ? `${at} of ${count}` : `${count} found`
    }
    if (at) return `Error ${at} of ${count}`
    return count === 1 ? '1 error' : `${count} errors`
  }

  const pick = (event: MouseEvent, n: number) => {
    const from = marked()
    if (event.shiftKey && props.onMark) {
      event.preventDefault()
      getSelection()?.removeAllRanges()
      picked = true
      props.onMark(
        from === undefined || from === n
          ? { line: n }
          : { line: Math.min(from, n), to: Math.max(from, n) },
      )
      return
    }
    picked = !event.metaKey && !event.ctrlKey && n !== props.at?.line
  }

  const counted = (count: number) =>
    count === 1 ? '1 line' : `${count.toLocaleString()} lines`
  /** Several lines somebody picked, or none. */
  const range = () => {
    const { at } = props
    return stepped() === undefined && at?.to !== undefined
      ? lines().slice(at.line - 1, at.to)
      : undefined
  }
  const overlays = useOverlays()
  const copy = async () => {
    const all = range() ?? lines()
    overlays.notify(
      (await copyText(all.map((line) => line.text).join('\n')))
        ? `${counted(all.length)} copied`
        : 'Could not copy the log',
    )
  }

  return (
    <div class={['log', { brief: brief() }]}>
      <div class="log-head">
        <Show when={props.state !== 'none'}>
          <State is={props.state} />
        </Show>
        <b>{props.title}</b>
        <span class="m">
          {props.loading ? 'Loading' : counted(lines().length)}
        </span>
        <div class="acts">
          <Show when={stops().length > 0 || needle()}>
            <span class="m" role="status">
              {place()}
            </span>
          </Show>
          <Show when={!brief() && stops().length > 0}>
            <Button quiet label="Previous" onClick={() => go(-1)}>
              <Icon name="up" />
            </Button>
            <Button quiet label="Next" onClick={() => go(1)}>
              <Icon name="down" />
            </Button>
          </Show>
          <Show when={!brief()}>
            <Input
              class="search"
              type="search"
              aria-label="Find in log"
              placeholder="Find"
              value={find()}
              onValueChange={look}
              onKeyDown={(event) => {
                if (event.key === 'Enter') go(event.shiftKey ? -1 : 1)
                if (event.key === 'Escape' && find()) {
                  event.preventDefault()
                  look('')
                }
              }}
              ref={(element) => {
                input = element
              }}
            />
          </Show>
          <Show when={timed()}>
            <Toggle label="Show times" pressed={stamps()} onChange={setStamps}>
              <Icon name="clock" />
            </Toggle>
          </Show>
          <Show when={!brief()}>
            <Toggle label="Wrap lines" pressed={wrap()} onChange={setWrap}>
              <Icon name="wrap" />
            </Toggle>
          </Show>
          <Show when={lines().length > 0}>
            <Button
              quiet
              label={
                range()
                  ? `Copy ${counted(range()?.length ?? 0)}`
                  : 'Copy the log'
              }
              onClick={() => void copy()}
            >
              <Icon name="clipboard" />
            </Button>
          </Show>
          <Show when={lines().length > 0 && props.onSave}>
            {(save) => (
              <Button quiet label="Download log" onClick={() => save()()}>
                <Icon name="install" />
              </Button>
            )}
          </Show>
        </div>
      </div>
      <Show when={props.cause}>
        <div class="cause">{props.cause}</div>
      </Show>
      <div
        class={['lines', { ts: stamps(), wrap: wraps() }]}
        style={{ '--digits': digits() }}
        ref={(element) => {
          frame = element
        }}
      >
        <ScrollArea
          stickToEnd={props.live}
          type="hover"
          controller={controller}
        >
          <ScrollAreaViewport
            role="region"
            aria-label={`Log of ${props.title}`}
            tabindex="0"
            onScroll={scrolled}
          >
            <ScrollAreaContent>
              <Show when={lines().length === 0 && !props.loading}>
                <div class="empty">
                  {props.live ? 'Nothing written yet' : 'Nothing was written'}
                </div>
              </Show>
              <Show when={folded()}>
                <Fold class="fold" onClick={() => setUnfolded(true)}>
                  {counted(folded()).replace(' ', ' earlier ')}
                </Fold>
              </Show>
              <For each={blocks()} keyed={false}>
                {(block) => (
                  <Block
                    lines={block()}
                    rows={rowsOf(block())}
                    find={needle()}
                    marks={isMarked}
                    lineHref={props.lineHref}
                    onPick={pick}
                    observe={observe}
                  />
                )}
              </For>
            </ScrollAreaContent>
          </ScrollAreaViewport>
          <ScrollAreaScrollbar orientation="vertical">
            <ScrollAreaThumb />
          </ScrollAreaScrollbar>
          <Show
            when={props.onLatest}
            fallback={
              <Show when={props.live}>
                <ScrollAreaScrollToEnd
                  class="btn icon tolatest"
                  aria-label="Latest"
                  title="Latest"
                >
                  <Icon name="end" />
                </ScrollAreaScrollToEnd>
              </Show>
            }
          >
            <Fold
              class="btn icon tolatest"
              aria-label="Latest"
              title="Latest"
              data-visible=""
              onClick={() => props.onLatest?.()}
            >
              <Icon name="end" />
            </Fold>
          </Show>
        </ScrollArea>
      </div>
    </div>
  )
}
