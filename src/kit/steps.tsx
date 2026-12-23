// Kit: Steps. A build's steps, each with a bar where it ran and as long as it
// took. Picking one shows its log beside them; the screen draws that.
import { Toggle, ToggleGroup } from '@ui-sdk/solid/toggle'
import type { JSX } from '@solidjs/web'
import { createEffect, createMemo, For, Show } from 'solid-js'
import { State, type StateName } from './state'
import { took } from './took'

export interface Step {
  id: string
  title: string
  state: StateName
  /** Milliseconds from the start of the build. */
  start: number
  /** Milliseconds. */
  duration: number
  /** Milliseconds it usually takes. */
  usual?: number
}

function lasted(step: Step): string {
  if (step.state === 'skip') return ''
  if (step.state === 'wait') return `~${took(step.usual ?? step.duration)}`
  return took(step.duration)
}

const LEAST = 0.6

export function Steps(props: {
  steps: ReadonlyArray<Step>
  /** The step whose log is shown. */
  open: string | undefined
  onOpen: (id: string) => void
  /** The log of the open step. */
  children: (step: () => Step) => JSX.Element
}) {
  const total = createMemo(() =>
    Math.max(
      1,
      ...props.steps.map(
        (step) => step.start + Math.max(step.duration, step.usual ?? 0),
      ),
    ),
  )
  const at = (time: number) => `${((time / total()) * 100).toFixed(2)}%`
  const shown = createMemo(() =>
    props.steps.find((step) => step.id === props.open && step.state !== 'wait'),
  )
  // On a phone the list is short and scrolls: the open step stays in it. The
  // page itself does not move.
  let list: HTMLDivElement | undefined
  const shownId = createMemo(() => shown()?.id)
  createEffect(shownId, () => {
    const on = list?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!list || !on) return
    const box = list.getBoundingClientRect()
    const at = on.getBoundingClientRect()
    if (at.top < box.top) list.scrollTop += at.top - box.top - 8
    if (at.bottom > box.bottom) list.scrollTop += at.bottom - box.bottom + 8
  })
  return (
    <Show when={props.steps.length > 0}>
      <div class="bench">
        <ToggleGroup
          ref={(element) => {
            list = element
          }}
          class="steps"
          orientation="vertical"
          aria-label="Steps"
          value={props.open === undefined ? [] : [props.open]}
          onValueChange={(next) => {
            const id = next.find((each) => each !== props.open)
            if (id !== undefined) props.onOpen(String(id))
          }}
        >
          <For each={props.steps} keyed={(step) => step.id}>
            {(step) => (
              <Toggle
                class={['step', step().state]}
                value={step().id}
                disabled={step().state === 'wait' || step().state === 'skip'}
              >
                <State is={step().state} />
                <span class="t">{step().title}</span>
                <span class="m">{lasted(step())}</span>
                <span class="lane">
                  <i
                    style={{
                      left: at(step().start),
                      width: `${Math.max(LEAST, (step().duration / total()) * 100).toFixed(2)}%`,
                    }}
                  />
                  <Show when={step().state !== 'wait' && step().usual}>
                    {(usual) => (
                      <u
                        style={{ left: at(step().start + usual()) }}
                        title={`Usually ${took(usual())}`}
                      />
                    )}
                  </Show>
                </span>
              </Toggle>
            )}
          </For>
        </ToggleGroup>
        <Show when={shown()}>{(step) => props.children(step)}</Show>
      </div>
    </Show>
  )
}
