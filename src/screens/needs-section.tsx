// "Needs you": what is stuck on this person, worst first. The first one is
// open, so what is wrong and what to do about it is on the page already.
import { createMemo, createSignal, For, Show } from 'solid-js'
import { dismiss } from '../data/dismissed'
import { leading, type Need } from '../data/needs'
import { since } from '../data/time'
import { Button, Fold, Row, Section } from '../kit'
import { NeedOpen } from './need-open'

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
  // Until someone chooses, the worst one that can say more is open.
  const [picked, setPicked] = createSignal<string | null>()
  const open = () =>
    picked() === undefined
      ? shown().find((need) => need.buildId)?.key
      : picked()
  return (
    <Show when={props.needs.length > 0}>
      <Section
        title="Needs you"
        count={props.needs.length}
        rest={
          rest() > 0
            ? { verb: `Show ${rest()} more`, onAct: () => setEvery(true) }
            : undefined
        }
      >
        <For each={shown()} keyed={(need) => need.key}>
          {(need) => {
            const isOpen = () => open() === need().key
            return (
              <Row
                state={need().is}
                app={props.local ? undefined : need().app}
                title={
                  props.local ? (need().here ?? need().title) : need().title
                }
                meta={need().meta}
                href={need().href}
                when={need().at ? since(need().at ?? 0) : undefined}
                open={
                  isOpen() && need().buildId ? (
                    <NeedOpen
                      buildId={need().buildId ?? ''}
                      failed={need().is === 'bad'}
                    />
                  ) : undefined
                }
              >
                <Show
                  when={need().buildId}
                  fallback={
                    <>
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
                    </>
                  }
                >
                  <Fold
                    of={need().title}
                    open={isOpen()}
                    onToggle={() => setPicked(isOpen() ? null : need().key)}
                  />
                </Show>
              </Row>
            )
          }}
        </For>
      </Section>
    </Show>
  )
}
