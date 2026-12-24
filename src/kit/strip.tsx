// Kit: Strip. A run of marks on a line, oldest on the left: one per build, or
// one per slot of time. Every mark leads to what it stands for and says it in text.
//
// It is one link, not one per mark: the mark under the pointer, or the one
// the arrow keys are on, decides where the link goes. Thirty rows of thirty
// links would be nine hundred stops for the Tab key.
import { useNavigate } from '@solidjs/router'
import { createMemo, createSignal, For, Show } from 'solid-js'

/**
 * `ok` ran, `bad` failed, `run` is still going, `skip` never finished, and
 * `none` is a slot in which nothing happened. `plain` is a value measured, not
 * a thing that went well or badly: grey, and as tall as it is, from nothing up.
 */
export type MarkState = 'ok' | 'bad' | 'run' | 'skip' | 'none' | 'plain'

export interface Mark {
  is: MarkState
  /** Height against the tallest mark, 0 to 1. */
  size: number
  /** The part of a slot's builds that failed, 0 to 1, drawn at its foot. */
  bad?: number
  /** The part that was canceled, drawn at its top in a tall one. */
  off?: number
  /** The fact the mark stands for: "#142 succeeded in 4m 10s, 2h ago". */
  title: string
  /** Absent for a slot with nothing behind it. */
  href?: string
}

/** Units of the drawing: one mark's width, with its gap, and the height. */
const STEP = 6
const BAR = 4
const TALL = 28
const LEAST = 4
/** How high a measured value stands that is at its limit, in pixels. */
const VALUE = 20
/** Measured values stand closer: a month of them beside a number. */
const CLOSE = 5

/** Drawn in this order, so what failed is never covered. */
const LOOKS = ['skip', 'plain', 'ok', 'run', 'bad'] as const

/** The other way round in a stack, each covering the foot of the one before. */
const STACK = ['skip', 'bad', 'ok'] as const

const tall = (size: number) => LEAST + (TALL - LEAST) * Math.min(1, size)

/** An upright mark at place `index`, standing on the floor. */
function line(index: number, height: number): string {
  return `M${index * STEP + BAR / 2} ${TALL}V${(TALL - height).toFixed(1)}`
}

/** A tall strip is a chart: what passed, what failed on it, then the rest. */
function stacked(marks: ReadonlyArray<Mark>, look: MarkState): string {
  const left = (mark: Mark) => {
    const off = mark.off ?? 0
    if (look === 'skip') return off ? 1 : 0
    if (look === 'bad') return mark.bad ? 1 - off : 0
    return look === 'ok' ? 1 - off - (mark.bad ?? 0) : 0
  }
  return marks
    .flatMap((mark, index) => {
      const height = TALL * mark.size * left(mark)
      return height > 0 ? [line(index, height)] : []
    })
    .join('')
}

/** Marks of one look as one path. */
function path(marks: ReadonlyArray<Mark>, look: MarkState): string {
  return marks
    .flatMap((mark, index) => {
      const height = look === 'plain' ? TALL * mark.size : tall(mark.size)
      if (look === 'bad' && mark.bad) {
        return line(index, height * mark.bad)
      }
      if (mark.is !== look) return []
      return line(index, height)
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
  /** A chart a hundred and more pixels high, for counts to compare. */
  tall?: boolean
  /** Marks that are values: where their limit is drawn, 0 to 1. */
  limit?: number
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
  const width = () => props.marks.length * STEP
  /** Wide, every mark has an equal part of the line, and stands in its middle. */
  const span = () =>
    props.wide
      ? `${(BAR - STEP) / 2} 0 ${width()} ${TALL}`
      : `0 0 ${width()} ${TALL}`
  const drawn = createMemo(() =>
    (props.tall ? STACK : LOOKS).flatMap((look) => {
      const d = (props.tall ? stacked : path)(props.marks, look)
      return d ? [{ look, d }] : []
    }),
  )
  const values = () => props.marks.some((each) => each.is === 'plain')
  /** Values that are fine stand under their limit, in half of the height. */
  const high = () => (values() ? (props.limit ? 2 : 1) * VALUE : TALL)
  /** Where the link leads before a mark is picked: the newest one. */
  const newest = () => props.marks.findLast((each) => each.href)

  const under = (event: MouseEvent & { currentTarget: Element }) => {
    const box = event.currentTarget.getBoundingClientRect()
    const share = (event.clientX - box.left) / box.width
    const index = Math.floor(share * props.marks.length)
    return Math.max(0, Math.min(last(), index))
  }
  const point = (event: PointerEvent & { currentTarget: Element }) =>
    setAt(under(event))
  // The cursor starts on the newest one, so what it reads is there at once.
  const arrive = (event: FocusEvent & { currentTarget: Element }) => {
    if (props.wide && event.currentTarget.matches(':focus-visible')) {
      setAt(last())
    }
  }
  let touched = false
  const [finger, setFinger] = createSignal<number>()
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
        class={[
          'marks',
          { wide: props.wide, tall: props.tall, measured: values() },
        ]}
        style={{ '--marks': props.wide ? props.marks.length : undefined }}
      >
        <Show when={props.name}>
          <b>{props.name}</b>
        </Show>
        <a
          href={(mark() ?? newest())?.href}
          // A drawing that leads nowhere is a picture, not half a link.
          role={newest() ? undefined : 'img'}
          tabindex={props.wide ? 0 : -1}
          aria-label={mark()?.title ?? props.label}
          title={props.wide ? undefined : (mark()?.title ?? props.label)}
          onPointerDown={(event) => {
            touched = event.pointerType === 'touch'
          }}
          onPointerEnter={point}
          onPointerMove={point}
          onPointerLeave={() => setAt(undefined)}
          onFocus={arrive}
          onBlur={() => {
            setAt(undefined)
            setFinger(undefined)
          }}
          onKeyDown={move}
          onClick={(event) => {
            // A finger has left by the time it clicks, and the pointer's last
            // move may not be drawn yet: the press itself says which mark.
            const pressed = event.detail > 0 ? under(event) : at()
            const to = (pressed === undefined ? newest() : props.marks[pressed])
              ?.href
            if (event.metaKey || event.ctrlKey || event.shiftKey) return
            event.preventDefault()
            // A finger covers what it points at: the first touch of a day in
            // a chart reads it out, the second goes there.
            if (props.tall && touched && pressed !== finger()) {
              setAt(pressed)
              setFinger(pressed)
              return
            }
            if (to) navigate(to)
          }}
        >
          <svg
            width={
              props.wide
                ? undefined
                : values()
                  ? props.marks.length * CLOSE
                  : width()
            }
            height={high()}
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
            <For each={drawn()} keyed={(each) => each.look}>
              {(each) => <path class={each().look} d={each().d} />}
            </For>
            <Show when={props.limit}>
              {(limit) => (
                <path
                  class="limit"
                  // On a pixel of its own, so it stays a hairline.
                  d={`M0 ${((Math.round(high() * (1 - limit())) - 0.5) * TALL) / high()}H${width()}`}
                />
              )}
            </Show>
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
