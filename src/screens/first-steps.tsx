// What a new Oore still needs before its first build, in the order it needs
// it. The inbox shows this until there is an app.
import {
  listIntegrationsOptions,
  listRunnersOptions,
} from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { Show } from 'solid-js'
import { answer } from '../data/answer'
import { optional, when } from '../data/cache'
import { client } from '../data/client'
import { links } from '../data/links'
import { can } from '../data/permissions'
import { machine } from '../data/runners'
import { session } from '../data/session'
import { sourceLine } from '../data/sources'
import { Button, Row, Section, type Act } from '../kit'

export function FirstSteps(props: { add: Act | undefined }) {
  const may = (what: Parameters<typeof can>[1]) => can(session().role, what)
  const runners = useQuery(() =>
    when(
      optional(listRunnersOptions({ client: client(), query: { limit: 1 } })),
      may('runners:read'),
    ),
  )
  const sources = useQuery(() =>
    when(
      optional(listIntegrationsOptions({ client: client() })),
      may('integrations:write'),
    ),
  )
  const runner = () =>
    may('runners:read') ? answer(runners)?.runners[0] : undefined
  const source = () =>
    may('integrations:write') ? answer(sources)?.integrations[0] : undefined
  const runnerLine = () => {
    const one = runner()
    return one && `${one.name} · ${machine(one)}`
  }
  const codeLine = () => {
    const one = source()
    return one && sourceLine(one)
  }
  return (
    <Section title="Before the first build">
      <Show when={may('runners:read')}>
        <Row
          state={runner() ? 'ok' : 'need'}
          title="A machine that builds"
          meta={runnerLine()}
        >
          <Show when={!runner() && may('runners:write')}>
            <Button href={links.runners()}>Add runner</Button>
          </Show>
        </Row>
      </Show>
      <Show when={may('integrations:write')}>
        <Row
          state={source() ? 'ok' : 'wait'}
          title="Where the code is"
          meta={codeLine()}
        >
          <Show when={!source()}>
            <Button href={links.sources()}>Connect source</Button>
          </Show>
        </Row>
      </Show>
      <Row state="wait" title="The first app">
        <Show when={props.add}>
          {(add) => (
            <Button primary onClick={() => add().onAct?.()}>
              {add().verb}
            </Button>
          )}
        </Show>
      </Row>
    </Section>
  )
}
