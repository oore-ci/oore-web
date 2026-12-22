// Kit: Strip. A run of marks on a line, oldest on the left: one per build, or
// one per slot of time. What passed stands on the line; what failed hangs
// below it. Every mark leads to what it stands for and says it in text.
//
// It is one link, not one per mark: the mark under the pointer, or the one
// the arrow keys are on, decides where the link goes. Thirty rows of thirty
// links would be nine hundred stops for the Tab key.
import { useNavigate } from '@solidjs/router'
import { createMemo, createSignal, For, Show } from 'solid-js'

/**
 * `ok` ran, `bad` failed, `run` is still going, `skip` never finished, and
 * `none` is a slot in which nothing happened.
 */
export type MarkState = 'ok' | 'bad' | 'run' | 'skip' | 'none'

export interface Mark {
  is: MarkState
  /** Height against the tallest mark, 0 to 1. */
  size: number
  /** The part of a slot's builds that failed, 0 to 1, drawn at its foot. */
  bad?: number
  /** The fact the mark stands for: "#142 passed in 4m 10s, 2h ago". */
  title: string
  /** Absent for a slot with nothing behind it. */
  href?: string
}

/** Units of the drawing: one mark's width, with its gap, and the height. */
const STEP = 6
const BAR = 4
/** Where the line is, how far a mark may rise, and how far one may hang. */
const LINE = 22
const TALL = 28
const LEAST = 4
const FEW = 10
const SOME = 48

/** Drawn in this order, so what failed is never covered. */
const LOOKS = ['skip', 'ok', 'run', 'bad'] as const

const tall = (size: number) => LEAST + (LINE - LEAST) * Math.min(1, size)

/** An upright mark at place `index`, `height` above the line. */
function line(index: number, height: number, from = LINE): string {
  return `M${index * STEP + BAR / 2} ${from}V${(LINE - height).toFixed(1)}`
}

/** Marks of one look as one path. */
function path(marks: ReadonlyArray<Mark>, look: MarkState): string {
  return marks
    .flatMap((mark, index) => {
      const height = tall(mark.size)
      if (look === 'bad' && mark.bad) {
        return line(index, height * mark.bad, TALL)
      }
      if (mark.is !== look) return []
      return line(index, height, look === 'bad' ? TALL : LINE)
    })
    .join('')
}

export function Strip(props: {
  /** What the marks are, and how they went: "Last 30 builds, 2 failed". */
  label: string
  marks: ReadonlyArray<Mark>
  /**
   * As wide as the board it is on, with the mark under the pointer read out
   * beside it. It takes focus and the arrow keys move along it.
   */
  wide?: boolean
  /** What stands before a wide one: "Last 24 hours". */
  name?: string
}) {
  const navigate = useNavigate()
  const [at, setAt] = createSignal<number>()
  const last = () => props.marks.length - 1
  const mark = createMemo(() => {
    const index = at()
    return index === undefined ? undefined : props.marks[index]
  })
  /** Wide, the first and the last mark sit on the page's own edges. */
  const span = () =>
    props.wide && last() > 0
      ? `${BAR / 2} 0 ${last() * STEP} ${TALL}`
      : `0 0 ${width()} ${TALL}`
  const width = () => props.marks.length * STEP
  /** Few marks on a wide strip are drawn broader, so it stays one shape. */
  const broad = () =>
    props.marks.length <= FEW
      ? '16px'
      : props.marks.length <= SOME
        ? '10px'
        : undefined
  const drawn = createMemo(() =>
    LOOKS.flatMap((look) => {
      const d = path(props.marks, look)
      return d ? [{ look, d }] : []
    }),
  )
  /** Where the link leads before a mark is picked: the newest one. */
  const newest = () => props.marks.findLast((each) => each.href)

  const under = (event: MouseEvent & { currentTarget: Element }) => {
    const box = event.currentTarget.getBoundingClientRect()
    const share = (event.clientX - box.left) / box.width
    const index = props.wide
      ? Math.round(share * last())
      : Math.floor(share * props.marks.length)
    return Math.max(0, Math.min(last(), index))
  }
  const point = (event: PointerEvent & { currentTarget: Element }) =>
    setAt(under(event))
  const move = (event: KeyboardEvent) => {
    const now = at() ?? last() + 1
    const next = new Map([
      ['ArrowLeft', now - 1],
      ['ArrowRight', now + 1],
      ['Home', 0],
      ['End', last()],
    ]).get(event.key)
    if (next === undefined) return
    event.preventDefault()
    setAt(Math.max(0, Math.min(last(), next)))
  }

  return (
    <Show when={props.marks.length > 0}>
      <div
        class={['strip', { wide: props.wide }]}
        style={{ '--broad': props.wide ? broad() : undefined }}
      >
        <Show when={props.name}>
          <b>{props.name}</b>
        </Show>
        <a
          href={(mark() ?? newest())?.href}
          tabindex={props.wide ? 0 : -1}
          aria-label={mark()?.title ?? props.label}
          title={props.wide ? undefined : (mark()?.title ?? props.label)}
          onPointerEnter={point}
          onPointerMove={point}
          onPointerLeave={() => setAt(undefined)}
          onBlur={() => setAt(undefined)}
          onKeyDown={move}
          onClick={(event) => {
            // A finger has left by the time it clicks, and the pointer's last
            // move may not be drawn yet: the press itself says which mark.
            const pressed = event.detail > 0 ? under(event) : at()
            const to = (pressed === undefined ? newest() : props.marks[pressed])
              ?.href
            if (event.metaKey || event.ctrlKey || event.shiftKey) return
            event.preventDefault()
            if (to) navigate(to)
          }}
        >
          <svg
            width={props.wide ? undefined : width()}
            height={TALL}
            viewBox={span()}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <Show when={props.wide && at() !== undefined}>
              <path
                class="at"
                d={`M${(at() ?? 0) * STEP + BAR / 2} 0V${TALL}`}
              />
            </Show>
            <path class="base" d={`M0 ${LINE}H${width()}`} />
            <For each={drawn()} keyed={(each) => each.look}>
              {(each) => <path class={each().look} d={each().d} />}
            </For>
          </svg>
        </a>
        <Show when={props.wide}>
          <div class="said" aria-live="polite">
            {mark()?.title ?? props.label}
          </div>
        </Show>
      </div>
    </Show>
  )
}
