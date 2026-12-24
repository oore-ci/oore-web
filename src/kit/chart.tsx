// Kit: Chart. Days beside each other, each as tall as what happened in it:
// a tall Strip with its scale, its colours in words and its ends named.
import { For } from 'solid-js'
import { scale } from './chart-scale'
import { Strip, type Mark } from './strip'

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
  const lines = () => {
    const { lines: count } = scale(props.top)
    return Array.from(
      { length: count + 1 },
      (_, index) => (props.top / count) * (count - index),
    )
  }
  return (
    <div class="chart">
      <div class="keys">
        <span class="ok">Succeeded</span>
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
