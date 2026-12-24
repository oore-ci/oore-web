// Kit: Shares. How much of a whole each of a few things has, day by day: one
// line for each, named where it ends. The line the page is about is orange.
import { createMemo, createSignal, For, Show } from 'solid-js'

export interface ShareLine {
  name: string
  /** A share a day, 0 to 1, oldest first. Nothing before it was there. */
  points: ReadonlyArray<number | null>
  /** What the page is about. */
  own?: boolean
}

const WIDE = 100
const HIGH = 100
/** Names closer than this, in percent of the height, would touch. */
const APART = 11

const percent = (share: number) =>
  share > 0 && share < 0.01 ? 'under 1%' : `${Math.round(share * 100)}%`

export function Shares(props: {
  /** What the lines are: "Devices that opened each version". */
  label: string
  /** The name of each day: "12 Dec". */
  days: ReadonlyArray<string>
  lines: ReadonlyArray<ShareLine>
}) {
  const [at, setAt] = createSignal<number>()
  const last = () => props.days.length - 1
  const x = (day: number) => (day / Math.max(1, last())) * WIDE
  const y = (share: number) => HIGH - share * HIGH
  const path = (line: ShareLine) => {
    let pen = 'M'
    return line.points
      .flatMap((share, day) => {
        if (share === null) return []
        const step = `${pen}${x(day).toFixed(2)} ${y(share).toFixed(2)}`
        pen = 'L'
        return [step]
      })
      .join('')
  }
  /** The page's own line is drawn last, over the others. */
  const drawn = () =>
    props.lines.toSorted((a, b) => Number(a.own ?? 0) - Number(b.own ?? 0))
  /** The names where the lines end, pushed apart where they would touch. */
  const names = createMemo(() => {
    const ends = props.lines
      .map((line) => ({ line, share: line.points.at(-1) ?? 0 }))
      .toSorted((a, b) => b.share - a.share)
    const least = HIGH - (ends.length - 1) * APART
    let from = 0
    return ends.map(({ line, share }, index) => {
      const top = Math.max(from, Math.min(y(share), least + index * APART))
      from = top + APART
      return { line, share, top }
    })
  })
  const said = () => {
    const day = at()
    if (day === undefined) return `${props.days[0]} to ${props.days[last()]}`
    const shares = props.lines.flatMap((line) => {
      const share = line.points[day]
      return share === null || share === undefined
        ? []
        : [`${line.name} ${percent(share)}`]
    })
    return `${props.days[day]}: ${shares.join(', ')}`
  }
  const under = (event: PointerEvent & { currentTarget: Element }) => {
    const box = event.currentTarget.getBoundingClientRect()
    const day = Math.round(((event.clientX - box.left) / box.width) * last())
    setAt(Math.max(0, Math.min(last(), day)))
  }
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
    <div class="shares">
      <div class="plot">
        <For each={[1, 0.5, 0]} keyed={false}>
          {(line) => (
            <span
              class="rule"
              style={{ top: `${y(line())}%` }}
              aria-hidden="true"
            >
              {percent(line())}
            </span>
          )}
        </For>
        <div
          class="area"
          role="img"
          tabindex="0"
          aria-label={`${props.label}. ${said()}`}
          onPointerMove={under}
          onPointerLeave={() => setAt(undefined)}
          onBlur={() => setAt(undefined)}
          onKeyDown={move}
        >
          <svg
            viewBox={`0 0 ${WIDE} ${HIGH}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <Show when={at() !== undefined}>
              <path class="at" d={`M${x(at() ?? 0)} 0V${HIGH}`} />
            </Show>
            <For each={drawn()} keyed={(line) => line.name}>
              {(line) => (
                <path class={line().own ? 'own' : 'other'} d={path(line())} />
              )}
            </For>
          </svg>
          <For each={drawn()} keyed={(line) => line.name}>
            {(line) => {
              const day = () => at() ?? last()
              const share = () => line().points[day()]
              return (
                <Show when={share() != null}>
                  <i
                    class={line().own ? 'own' : 'other'}
                    style={{
                      left: `${x(day())}%`,
                      top: `${y(share() ?? 0)}%`,
                    }}
                  />
                </Show>
              )
            }}
          </For>
        </div>
        <div class="names" aria-hidden="true">
          <For each={names()} keyed={(name) => name.line.name}>
            {(name) => (
              <span
                class={{ own: name().line.own }}
                style={{ top: `${name().top}%` }}
              >
                {name().line.name} <b>{percent(name().share)}</b>
              </span>
            )}
          </For>
        </div>
      </div>
      <div class="said" aria-live="polite">
        {said()}
      </div>
    </div>
  )
}
