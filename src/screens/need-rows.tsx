// What needs someone, a row each: what is wrong, and a cross on what only
// informs. What did not load can be asked for again.
import { createSignal, For, Show } from 'solid-js'
import { dismiss } from '../data/dismissed'
import type { Need } from '../data/needs'
import { since } from '../data/time'
import { askAgain } from '../data/use-needs'
import { Button, Icon, Row, stayNear } from '../kit'

function TryAgain() {
  const [asking, setAsking] = createSignal(false)
  const ask = async () => {
    const stay = stayNear()
    setAsking(true)
    await askAgain()
    setAsking(false)
    stay()
  }
  return (
    <Button pending={asking()} onClick={() => void ask()}>
      Try again
    </Button>
  )
}

function putAway(note: string): void {
  const stay = stayNear()
  dismiss(note)
  stay()
}

export function NeedRows(props: {
  needs: ReadonlyArray<Need>
  /** On the app's own page a row need not name the app. */
  here?: boolean
  /** On the wall there is nobody to press. */
  wall?: boolean
}) {
  return (
    <For each={props.needs} keyed={(need) => need.key}>
      {(need) => (
        <Row
          state={need().mark ?? need().is}
          title={(props.here ? need().here : undefined) ?? need().title}
          meta={need().meta}
          href={need().href}
          when={need().at ? since(need().at ?? 0) : undefined}
        >
          <Show when={need().again && !props.wall}>
            <TryAgain />
          </Show>
          <Show when={props.wall ? undefined : need().note}>
            {(note) => (
              <Button quiet label="Dismiss" onClick={() => putAway(note())}>
                <Icon name="close" />
              </Button>
            )}
          </Show>
        </Row>
      )}
    </For>
  )
}
