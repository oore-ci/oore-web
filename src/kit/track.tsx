// Kit: Track. A build's steps in the order they run, each as long as the
// time it took. Solid has happened, hatched is expected. On the board it
// also chooses which step's log is open.
import { Toggle, ToggleGroup } from '@ui-sdk/solid/toggle'
import { createMemo, For, Show } from 'solid-js'
import type { Step } from './steps'
import { took } from './took'

const LOOK = {
  ok: 'ran',
  run: 'on',
  bad: 'fail',
  wait: 'next',
  skip: 'skip',
} as const

const lookOf = (step: Pick<Step, 'state'>) =>
  step.state === 'run' || step.state === 'bad' || step.state === 'wait'
    ? LOOK[step.state]
    : step.state === 'skip'
      ? LOOK.skip
      : LOOK.ok

const LEAST = 1

export function Track(props: {
  label: string
  steps: ReadonlyArray<Step>
  /** The step whose log is open. */
  picked?: string
  onPick?: (id: string) => void
}) {
  return (
    <ToggleGroup
      class="track"
      aria-label={props.label}
      value={props.picked === undefined ? [] : [props.picked]}
      onValueChange={(next) => {
        const id = next.find((each) => each !== props.picked) ?? props.picked
        if (id !== undefined) props.onPick?.(String(id))
      }}
    >
      <For each={props.steps} keyed={(step) => step.id}>
        {(step) => {
          const time = () =>
            step().state === 'wait'
              ? `usually ${took(step().usual ?? step().duration)}`
              : step().state === 'skip'
                ? 'skipped'
                : took(step().duration)
          const length = () => Math.max(step().usual ?? 0, step().duration)
          return (
            <Toggle
              class={['seg', lookOf(step())]}
              value={step().id}
              style={{
                '--t': String(Math.max(LEAST, Math.round(length() / 1000))),
                '--p': `${Math.min(100, (step().duration / Math.max(1, length())) * 100).toFixed(1)}%`,
              }}
              title={`${step().title}, ${time()}`}
              aria-label={`${step().title}, ${time()}`}
            >
              <span class="seg-name">
                <b>{step().title}</b>
                {time()}
              </span>
              <span class="seg-bar">
                <i />
              </span>
            </Toggle>
          )
        }}
      </For>
    </ToggleGroup>
  )
}

export interface Ran {
  state: 'ok' | 'run' | 'bad' | 'wait' | 'skip'
  /** Seconds. */
  length: number
}

const WIDTH = 132
const GAP = 2
const THIN = 2

/**
 * The same steps at list size: one drawing, no words but its label. A
 * failed step hangs below the line.
 */
export function Ticks(props: { label: string; steps: ReadonlyArray<Ran> }) {
  const drawn = createMemo(() => {
    const total = props.steps.reduce((sum, step) => sum + step.length, 0) || 1
    const room = WIDTH - GAP * (props.steps.length - 1)
    const free = Math.max(0, room - THIN * props.steps.length)
    let x = 0
    return props.steps.map((step) => {
      const width = THIN + (free * step.length) / total
      const at = x
      x += width + GAP
      return { state: step.state, x: at.toFixed(1), width: width.toFixed(1) }
    })
  })
  return (
    <Show when={props.steps.length > 0}>
      <svg
        class="ticks"
        viewBox={`0 0 ${WIDTH} 10`}
        width={WIDTH}
        height="10"
        role="img"
        aria-label={props.label}
      >
        <For each={drawn()} keyed={false}>
          {(step) => (
            <rect
              class={step().state}
              x={step().x}
              y="0"
              width={step().width}
              height={step().state === 'bad' ? 10 : 6}
              rx="1.5"
            />
          )}
        </For>
      </svg>
    </Show>
  )
}
