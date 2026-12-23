// Kit: Chart. Days beside each other, each as tall as what happened in it:
// a tall Strip with its scale, its colours in words and its ends named.
import { For } from 'solid-js'
import { Strip, type Mark } from './strip'

const LINES = 3

/** The next round number a scale of three lines can end on. */
export function scaleTop(most: number): number {
  const steps = [1, 2, 5]
  for (let ten = 1; ; ten *= 10) {
    const step = steps.find((each) => each * ten * LINES >= most)
    if (step) return step * ten * LINES
  }
}

export function Chart(props: {
  /** What it adds up to: "143 builds, 12 failed". */
  label: string
  /** Sized against `top`. */
  marks: ReadonlyArray<Mark>
  /** What the highest line stands for, from `scaleTop`. */
  top: number
  /** What the first and the last mark are called. */
  ends: readonly [string, string]
}) {
  const lines = () =>
    Array.from(
      { length: LINES + 1 },
      (_, index) => (props.top / LINES) * (LINES - index),
    )
  return (
    <div class="chart">
      <div class="keys">
        <span class="ok">Passed</span>
        <span class="bad">Failed</span>
        <span>Canceled</span>
      </div>
      <div class="axis" aria-hidden="true">
        <For each={lines()} keyed={false}>
          {(line) => <span>{line()}</span>}
        </For>
      </div>
      <Strip wide tall label={props.label} marks={props.marks} />
      <div class="ends" aria-hidden="true">
        <span>{props.ends[0]}</span>
        <span>{props.ends[1]}</span>
      </div>
    </div>
  )
}
