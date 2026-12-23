// "Needs you" on an app's own page: what is stuck there, worst first.
import { createSignal, For, Show } from 'solid-js'
import { dismiss } from '../data/dismissed'
import type { Need } from '../data/needs'
import { since } from '../data/time'
import { Button, Row, Section, type Act } from '../kit'

/** The page is about the app; the rest of what it needs is a click away. */
const FEW = 3

export function NeedsSection(props: { needs: Array<Need> }) {
  const [every, setEvery] = createSignal(false)
  const shown = () => (every() ? props.needs : props.needs.slice(0, FEW))
  const rest = (): Act | undefined => {
    const left = props.needs.length - shown().length
    return left > 0
      ? {
          verb: `${left} more`,
          onAct: () => {
            setEvery(true)
          },
        }
      : undefined
  }
  return (
    <Show when={props.needs.length > 0}>
      <Section title="Needs you" count={props.needs.length} rest={rest()}>
        <For each={shown()} keyed={(need) => need.key}>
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
