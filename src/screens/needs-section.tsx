import { createMemo, createSignal, For, Show } from 'solid-js'
import { dismiss } from '../data/dismissed'
import { leading, type Need } from '../data/needs'
import { Button, Row, Section } from '../kit'

export function NeedsSection(props: {
  needs: Array<Need>
  /** Prefer `need.here` when rendered inside one app's own page. */
  local?: boolean
  /** The rows shown before the rest is asked for. */
  most?: number
}) {
  const [every, setEvery] = createSignal(false)
  const shown = createMemo(() =>
    props.most === undefined || every()
      ? props.needs
      : leading(props.needs, props.most),
  )
  const rest = () => props.needs.length - shown().length
  return (
    <Show when={props.needs.length > 0}>
      <Section
        title="Needs you"
        count={props.needs.length}
        action={
          rest() > 0
            ? {
                verb: `Show ${rest()} more`,
                onAct: () => setEvery(true),
              }
            : undefined
        }
      >
        <For each={shown()} keyed={(need) => need.key}>
          {(need) => (
            <Row
              state={need().is}
              title={props.local ? (need().here ?? need().title) : need().title}
              meta={need().meta}
              href={need().href}
            >
              <Show when={need().note}>
                {(note) => (
                  <Button quiet onClick={() => dismiss(note())}>
                    Dismiss
                  </Button>
                )}
              </Show>
              <Show when={need().href}>
                {(href) => <Button href={href()}>{need().verb}</Button>}
              </Show>
            </Row>
          )}
        </For>
      </Section>
    </Show>
  )
}
