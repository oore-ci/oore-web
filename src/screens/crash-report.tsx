// What one device reported about a crash: its stacks, the state it was in and
// what the app wrote down before.
import type { CrashEvent } from '@oore/client/models'
import { createMemo, createSignal, For, Show } from 'solid-js'
import { known, unanswered } from '../data/answer'
import {
  eventFacts,
  momentLines,
  stackLines,
  stacksOf,
  stackTitle,
} from '../data/crash'
import { useCrashEvent, type CrashRef } from '../data/use-crash'
import {
  Button,
  Coming,
  Empty,
  Icon,
  Log,
  Mono,
  Row,
  Section,
  Views,
} from '../kit'
import { offered, useTabParam } from './screen-helpers'

function Stacks(props: { event: CrashEvent }) {
  const [every, setEvery] = createSignal(false)
  const stacks = createMemo(() => stacksOf(props.event))
  const shown = () =>
    every() ? [...stacks().lead, ...stacks().rest] : stacks().lead
  return (
    <>
      <For each={shown()} keyed={false}>
        {(trace, index) => (
          <Log
            of={`${props.event.event.id} ${index}`}
            title={stackTitle(trace())}
            cause={trace().message || undefined}
            state={trace().blamed || index === 0 ? 'bad' : 'none'}
            lines={stackLines(trace())}
          />
        )}
      </For>
      <Show when={!every() && stacks().rest.length > 0}>
        <Button onClick={() => setEvery(true)}>
          {stacks().rest.length === 1
            ? '1 more thread'
            : `${stacks().rest.length} more threads`}
        </Button>
      </Show>
      <Show when={props.event.traces.length === 0}>
        <Empty title="Crashlytics has no stack trace for it" />
      </Show>
    </>
  )
}

const PARTS = ['stack', 'device', 'keys', 'logs'] as const

export function CrashReportPart(props: {
  of: CrashRef
  /** Which report. */
  eventId: string
  /** When and where it was: "2h ago, Pixel 8". */
  name: string
  /** Its place among the ones that are kept, the newest first. */
  at: number
  count: number
  onStep: (by: number) => void
}) {
  const asked = useCrashEvent(
    () => props.of,
    () => props.eventId,
  )
  const [part, setPart] = useTabParam(PARTS, 'stack', 'part')
  const event = () => {
    const now = known(asked)
    return now && 'event' in now ? now.event : undefined
  }
  const why = () => {
    const now = known(asked)
    return now && 'why' in now ? now.why : undefined
  }
  const session = () => event()?.session
  const lines = createMemo(() => {
    const now = session()
    return now ? momentLines(now) : []
  })
  const parts = () => [
    { id: 'stack', title: 'Stack trace' },
    { id: 'device', title: 'Device' },
    ...(session()?.keys.length ? [{ id: 'keys', title: 'Keys' }] : []),
    ...(lines().length > 0 ? [{ id: 'logs', title: 'Logs' }] : []),
  ]
  const shown = () => offered(parts(), part())
  return (
    <Section
      title="Report"
      aside={
        props.count > 1
          ? `${props.at + 1} of ${props.count}, ${props.name}`
          : props.name
      }
      bare={shown() === 'stack' || shown() === 'logs'}
      views={
        <>
          <Show when={props.at > 0}>
            <Button quiet label="Newer report" onClick={() => props.onStep(-1)}>
              <Icon name="left" />
            </Button>
          </Show>
          <Show when={props.at + 1 < props.count}>
            <Button quiet label="Older report" onClick={() => props.onStep(1)}>
              <Icon name="right" />
            </Button>
          </Show>
          <Views
            label="Part of the report"
            value={shown()}
            onChange={setPart}
            options={parts()}
          />
        </>
      }
    >
      <Show
        when={event()}
        fallback={
          <Show
            when={!asked.isPending && (why() || unanswered(asked))}
            fallback={<Coming lines={8} />}
          >
            <Empty
              title={why() ?? 'This report did not load'}
              action={{ verb: 'Try again', onAct: () => void asked.refetch() }}
            />
          </Show>
        }
      >
        {(now) => (
          <>
            <Show when={shown() === 'stack'}>
              <Stacks event={now()} />
            </Show>
            <Show when={shown() === 'device'}>
              <For each={eventFacts(now())} keyed={(fact) => fact.label}>
                {(fact) => (
                  <Row title={fact().label} end={{ text: fact().value }} />
                )}
              </For>
            </Show>
            <Show when={shown() === 'keys'}>
              <For each={session()?.keys} keyed={(key) => key.name}>
                {(key) => (
                  <Row
                    title={<Mono>{key().name}</Mono>}
                    end={{ text: key().value }}
                  />
                )}
              </For>
            </Show>
            <Show when={shown() === 'logs'}>
              <Log
                of={`${now().event.id} logs`}
                title="Before the crash"
                state="none"
                lines={lines()}
              />
            </Show>
          </>
        )}
      </Show>
    </Section>
  )
}
