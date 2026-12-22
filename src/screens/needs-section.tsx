// "Needs you" on an app's own page: what is stuck there, worst first.
import { For, Show } from 'solid-js'
import { dismiss } from '../data/dismissed'
import type { Need } from '../data/needs'
import { since } from '../data/time'
import { Button, Row, Section } from '../kit'

export function NeedsSection(props: { needs: Array<Need> }) {
  return (
    <Show when={props.needs.length > 0}>
      <Section title="Needs you" count={props.needs.length}>
        <For each={props.needs} keyed={(need) => need.key}>
          {(need) => (
            <Row
              state={need().mark ?? need().is}
              title={need().here ?? need().title}
              meta={need().meta}
              href={need().href}
              when={need().at ? since(need().at ?? 0) : undefined}
            >
              <Show when={need().note}>
                {(note) => (
                  <Button quiet onClick={() => dismiss(note())}>
                    Dismiss
                  </Button>
                )}
              </Show>
            </Row>
          )}
        </For>
      </Section>
    </Show>
  )
}
