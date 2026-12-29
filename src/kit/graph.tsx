// Kit: Graph. Values over days or versions, a line for each thing: its scale
// on the left, a legend that hides and shows lines, and what was measured on
// the day under the pointer. A colour is one thing whatever else is drawn; a
// dashed line is the same thing on the other platform.
import { Toggle } from '@ui-sdk/solid/toggle'
import { createMemo, createSignal, For, Show } from 'solid-js'
import { scale } from './chart-scale'
import { moved } from './cursor'

/** One of the four line colours, or grey for what stands for the rest. */
export type Tone = 1 | 2 | 3 | 4 | undefined

export interface GraphKey {
  /** What it is called in the legend: "2.4.0". */
  name: string
  tone: Tone
}

export interface GraphLine {
  /** The name in the legend that hides and shows it. */
  of: string
  /** Which one of that name it is: "2.4.0". The legend says it too. */
  version?: string
  /** What tells it from the others of that name: "iPhone". */
  on?: string
  dashed?: boolean
  /** A value a day, oldest first. Nothing is a gap. */
  points: ReadonlyArray<number | null>
}

const WIDE = 100
const HIGH = 100
/** Names closer than this, in percent of the height, would touch. */
const APART = 9
/** As many lines as have room for a name where they end. */
const NAMED = 4
/** Past this part of the width there is more room on the left. */
const TURN = 0.6

const titled = (line: GraphLine) =>
  [line.of, line.version, line.on].filter(Boolean).join(' ')

const shade = (tone: Tone) => ({
  '--tone': tone ? `var(--line-${tone})` : 'var(--edge)',
})

/** The words stand on the side of the day that has room for them. */
const beside = (day: number) =>
  day > TURN * WIDE ? { right: `${WIDE - day}%` } : { left: `${day}%` }

export function Graph(props: {
  /** What the lines are: "Share of active devices". */
  label: string
  /** The name of each day or version, oldest first. */
  days: ReadonlyArray<string>
  keys: ReadonlyArray<GraphKey>
  lines: ReadonlyArray<GraphLine>
  /** A value in words: "19%". */
  say: (value: number) => string
  /** The most there can be. Without it, the scale ends above what was most. */
  most?: number
  /** Where the scale starts, for what never comes near zero. */
  least?: number
  /** Where a store starts to count it against the app. */
  limit?: number
}) {
  const [at, setAt] = createSignal<number>()
  /** Names that were pressed away. They stay so while others come and go. */
  const [off, setOff] = createSignal<ReadonlyArray<string>>([])
  const legend = createMemo(() => {
    const here = new Set(props.lines.map((line) => line.of))
    return props.keys.filter((key) => here.has(key.name))
  })
  /** The versions a name stands for, one where both platforms agree. */
  const versionsOf = (name: string) =>
    [
      ...new Set(
        props.lines.flatMap((line) =>
          line.of === name && line.version ? [line.version] : [],
        ),
      ),
    ].join(', ')
  /** One line alone is what the number over the graph already says. */
  const keys = () => (legend().length > 1 ? legend() : [])
  const lines = createMemo(() => {
    const on = props.lines.filter((line) => !off().includes(line.of))
    // Nothing at all to see is never what was meant.
    return on.length > 0 ? on : props.lines
  })
  const isOn = (name: string) => lines().some((line) => line.of === name)
  const press = (name: string) => {
    const next = isOn(name)
      ? [
          ...off().filter((each) => props.lines.some((l) => l.of === each)),
          name,
        ]
      : off().filter((each) => each !== name)
    // The last one pressed away brings all of them back.
    setOff(props.lines.every((line) => next.includes(line.of)) ? [] : next)
  }
  const tone = (line: GraphLine) =>
    props.keys.find((key) => key.name === line.of)?.tone
  const look = (line: GraphLine) => shade(tone(line))

  const least = () => props.least ?? 0
  /** The values at the rules, from the top down. */
  const rules = createMemo(() => {
    if (props.most !== undefined) {
      return [props.most, (props.most + least()) / 2, least()]
    }
    // Every line counts, so that hiding one does not move the others.
    const known = props.lines.flatMap((line) =>
      line.points.flatMap((value) => value ?? []),
    )
    const most = Math.max(...known, props.limit ?? 0)
    if (!(most > 0)) return [1, 0]
    // The steps are for whole numbers; a rate is counted in its own digits.
    const digit = 10 ** (Math.floor(Math.log10(most)) - 1)
    const { top, lines: count } = scale(Math.ceil((most / digit) * 1.04))
    return Array.from(
      { length: count + 1 },
      (_, index) => (top / count) * (count - index) * digit,
    )
  })
  const top = () => rules()[0]
  const last = () => props.days.length - 1
  const x = (day: number) => (last() > 0 ? (day / last()) * WIDE : WIDE)
  const y = (value: number) =>
    HIGH - ((value - least()) / (top() - least())) * HIGH
  const path = (line: GraphLine) => {
    let pen = 'M'
    return line.points
      .map((value, day) => {
        if (value === null) {
          pen = 'M'
          return ''
        }
        const step = `${pen}${x(day).toFixed(2)} ${y(value).toFixed(2)}`
        pen = 'L'
        return step
      })
      .join('')
  }
  /** The first colours are the ones to see, so they are drawn last. */
  const drawn = () =>
    lines().toSorted((a, b) => (tone(b) ?? HIGH) - (tone(a) ?? HIGH))
  const newest = (line: GraphLine) => line.points.findLast((v) => v !== null)
  const named = () => props.lines.length > 1 && props.lines.length <= NAMED
  /** The names where the lines end, pushed apart where they would touch. */
  const names = createMemo(() => {
    const ends = lines()
      .map((line) => ({ line, value: newest(line) ?? 0 }))
      .toSorted((a, b) => b.value - a.value)
    const least = HIGH - (ends.length - 1) * APART
    let from = 0
    return ends.map(({ line, value }, index) => {
      const down = Math.max(from, Math.min(y(value), least + index * APART))
      from = down + APART
      return { line, value, top: down }
    })
  })
  /** What was measured on a day, most first. */
  const read = (day: number) =>
    lines()
      .flatMap((line) => {
        const value = line.points[day]
        return value === null || value === undefined ? [] : [{ line, value }]
      })
      .toSorted((a, b) => b.value - a.value)
  const said = () => {
    const day = at() ?? last()
    const values = read(day).map(
      ({ line, value }) => `${titled(line)} ${props.say(value)}`,
    )
    return `${props.days[day]}: ${values.join(', ') || 'no data'}`
  }
  const under = (event: PointerEvent & { currentTarget: Element }) => {
    const box = event.currentTarget.getBoundingClientRect()
    const day = Math.round(((event.clientX - box.left) / box.width) * last())
    setAt(Math.max(0, Math.min(last(), day)))
  }
  const dashes = () => {
    const both = new Map(props.lines.map((line) => [line.on, line.dashed]))
    return both.size > 1 ? [...both] : []
  }
  return (
    <div class={['graph', { named: named() }]}>
      <Show when={keys().length > 0 || dashes().length > 0 || props.limit}>
        <div class="legend">
          <For each={keys()} keyed={(key) => key.name}>
            {(key) => (
              <Toggle
                class="btn q"
                style={shade(key().tone)}
                pressed={isOn(key().name)}
                onPressedChange={() => press(key().name)}
              >
                {[key().name, versionsOf(key().name)].filter(Boolean).join(' ')}
              </Toggle>
            )}
          </For>
          <For each={dashes()} keyed={([on]) => on ?? ''}>
            {(each) => (
              <span class={['on m', { dashed: each()[1] }]}>{each()[0]}</span>
            )}
          </For>
          <Show when={props.limit}>
            {(limit) => (
              <span class="on m">{`Limit ${props.say(limit())}`}</span>
            )}
          </Show>
        </div>
      </Show>
      <div class="plot">
        <For each={rules()} keyed={false}>
          {(rule) => (
            <span
              class="rule m"
              style={{ top: `${y(rule())}%` }}
              aria-hidden="true"
            >
              {rule() === 0 ? '0' : props.say(rule())}
            </span>
          )}
        </For>
        <div
          class="area"
          role="img"
          tabindex="0"
          aria-label={`${props.label}. ${said()}`}
          onPointerDown={under}
          onPointerMove={under}
          onPointerLeave={() => setAt(undefined)}
          onBlur={() => setAt(undefined)}
          onKeyDown={(event) => setAt(moved(event, at(), last()))}
        >
          <svg
            viewBox={`0 0 ${WIDE} ${HIGH}`}
            preserveAspectRatio="none"
            width="100%"
            height="100%"
            aria-hidden="true"
          >
            <Show when={at() !== undefined}>
              <path class="at" d={`M${x(at() ?? 0)} 0V${HIGH}`} />
            </Show>
            <Show when={props.limit}>
              {(limit) => <path class="limit" d={`M0 ${y(limit())}H${WIDE}`} />}
            </Show>
            <For each={drawn()} keyed={titled}>
              {(line) => (
                <path
                  stroke-width="2"
                  stroke-dasharray={line().dashed ? '5 5' : undefined}
                  style={look(line())}
                  d={path(line())}
                />
              )}
            </For>
          </svg>
          <For each={drawn()} keyed={titled}>
            {(line) => {
              const day = () =>
                at() ?? line().points.findLastIndex((value) => value !== null)
              const value = () => line().points[day()]
              return (
                <Show when={value() != null}>
                  <i
                    style={{
                      ...look(line()),
                      left: `${x(day())}%`,
                      top: `${y(value() ?? 0)}%`,
                    }}
                  />
                </Show>
              )
            }}
          </For>
          <Show when={at() !== undefined}>
            <div class="told" style={beside(x(at() ?? 0))} aria-hidden="true">
              <span class="m">{props.days[at() ?? 0]}</span>
              <For
                each={read(at() ?? 0)}
                keyed={({ line }) => titled(line)}
                fallback={<span>No data</span>}
              >
                {(each) => (
                  <span
                    class={{ dashed: each().line.dashed }}
                    style={look(each().line)}
                  >
                    {titled(each().line)} <b>{props.say(each().value)}</b>
                  </span>
                )}
              </For>
            </div>
          </Show>
        </div>
        <Show when={named()}>
          <div class="names" aria-hidden="true">
            <For each={names()} keyed={({ line }) => titled(line)}>
              {(name) => (
                <span style={{ top: `${name().top}%` }}>
                  {titled(name().line)} <b>{props.say(name().value)}</b>
                </span>
              )}
            </For>
          </div>
        </Show>
      </div>
      <div class="ends m" aria-hidden="true">
        <span>{props.days[0]}</span>
        <span>{props.days[last()]}</span>
      </div>
    </div>
  )
}
