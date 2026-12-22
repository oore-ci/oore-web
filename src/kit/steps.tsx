// Kit: Steps. A build's log as one dark sheet with a heading for each step.
// One step is open at a time; the screen renders what it shows, its Log.
import { Button } from '@ui-sdk/solid/button'
import type { JSX } from '@solidjs/web'
import { For, Show } from 'solid-js'
import { Dial, type StateName } from './dial'
import { Icon } from './icon'
import { took } from './took'

export interface Step {
  id: string
  title: string
  state: StateName
  /** Milliseconds from the start of the build. */
  start: number
  /** Milliseconds. */
  duration: number
  /** Milliseconds it usually takes, while it has not finished. */
  usual?: number
}

export function StepHead(props: {
  title: string
  state: StateName
  share?: number
  meta: string
  /** Absent where there is nothing to open or fold. */
  onToggle?: () => void
  open: boolean
}) {
  const said = () => (
    <>
      <Dial is={props.state} share={props.share} />
      <span class="t">{props.title}</span>
      <span class="m">{props.meta}</span>
    </>
  )
  return (
    <Show
      when={props.onToggle}
      fallback={<span class="step-head">{said()}</span>}
    >
      <Button
        class="step-head"
        aria-expanded={props.open ? 'true' : 'false'}
        onClick={() => props.onToggle?.()}
      >
        {said()}
        <Icon name="down" />
      </Button>
    </Show>
  )
}

function lasted(step: Step): string {
  if (step.state === 'skip') return 'Skipped'
  if (step.state === 'wait') {
    return `Usually ${took(step.usual ?? step.duration)}`
  }
  return took(step.duration)
}

export function Steps(props: {
  steps: ReadonlyArray<Step>
  /** The open step. */
  open: string | undefined
  onOpen: (id: string | undefined) => void
  /**
   * What the open step shows. It is given an accessor: the same view stays
   * while another step opens or a running one grows.
   */
  children: (step: () => Step, fold: () => void) => JSX.Element
}) {
  return (
    <Show when={props.steps.length > 0}>
      <section class="log" aria-label="Log">
        <For each={props.steps} keyed={(step) => step.id}>
          {(step) => (
            <Show
              when={props.open === step().id && step().state !== 'wait'}
              fallback={
                <div class="log-head">
                  <StepHead
                    title={step().title}
                    state={step().state}
                    meta={lasted(step())}
                    open={false}
                    onToggle={
                      step().state === 'wait' || step().state === 'skip'
                        ? undefined
                        : () => props.onOpen(step().id)
                    }
                  />
                </div>
              }
            >
              {props.children(step, () => props.onOpen(undefined))}
            </Show>
          )}
        </For>
      </section>
    </Show>
  )
}
