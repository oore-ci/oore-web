// What needs someone, a row each: what is wrong, and a cross on what only
// informs.
import { For, Show } from 'solid-js'
import { dismiss } from '../data/dismissed'
import type { Need } from '../data/needs'
import { since } from '../data/time'
import { Button, Icon, Row } from '../kit'

export function NeedRows(props: {
  needs: ReadonlyArray<Need>
  /** On the app's own page a row need not name the app. */
  here?: boolean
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
          <Show when={need().note}>
            {(note) => (
              <Button quiet label="Dismiss" onClick={() => dismiss(note())}>
                <Icon name="close" />
              </Button>
            )}
          </Show>
        </Row>
      )}
    </For>
  )
}
