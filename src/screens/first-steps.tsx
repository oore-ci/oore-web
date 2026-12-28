// What an Oore still needs before a first build succeeds, in the order it
// needs it. Home shows this until there is one. The first step that is open
// has the page's orange button.
import type { Build, Project } from '@oore/client/models'
import { listRunnersOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, createSignal, Show } from 'solid-js'
import { answer, unanswered } from '../data/answer'
import { statusWord } from '../data/build-cells'
import { isGoing, listState } from '../data/builds'
import { optional, when } from '../data/cache'
import { client } from '../data/client'
import { links } from '../data/links'
import { can } from '../data/permissions'
import { machine } from '../data/runners'
import { session } from '../data/session'
import { ActButton, Row, Section, type Act } from '../kit'
import { AddRunner } from './add-runner'

const UNKNOWN = 'Did not load'

export function FirstSteps(props: {
  add?: Act
  /** The first app, once there is one. */
  app?: Project
  run?: Act
  /** The newest build, once there is one. */
  build?: Build
}) {
  const may = (what: Parameters<typeof can>[1]) => can(session().role, what)
  const runners = useQuery(() =>
    when(
      optional(listRunnersOptions({ client: client(), query: { limit: 1 } })),
      may('runners:read'),
    ),
  )
  const runner = () => answer(runners, may('runners:read'))?.runners[0]
  const noRunner = () =>
    may('runners:read') && !runner() && !unanswered(runners)
  const lead = createMemo(() =>
    noRunner() && may('runners:write') ? 'runner' : props.app ? 'build' : 'app',
  )
  const runnerLine = () => {
    const one = runner()
    if (one) return `${one.name} · ${machine(one)}`
    return unanswered(runners, may('runners:read')) ? UNKNOWN : undefined
  }
  const buildLine = () => {
    const { build } = props
    return build && `#${build.build_number} · ${statusWord(build)}`
  }
  const [joining, setJoining] = createSignal(false)
  return (
    <Section title="Before the first build">
      <Show when={may('runners:read')}>
        <Row
          state={runner() ? 'ok' : 'need'}
          title="A runner"
          meta={runnerLine()}
        >
          <Show when={noRunner() && may('runners:write')}>
            <ActButton
              primary={lead() === 'runner'}
              act={{ verb: 'Add runner', onAct: () => void setJoining(true) }}
            />
          </Show>
        </Row>
      </Show>
      <Row
        state={props.app ? 'ok' : 'wait'}
        title="The first app"
        meta={props.app?.name}
        href={props.app && links.app(props.app.id)}
      >
        <Show when={props.app ? undefined : props.add}>
          {(add) => <ActButton primary={lead() === 'app'} act={add()} />}
        </Show>
      </Row>
      <Row
        state={props.build ? listState(props.build) : 'wait'}
        title="A build that succeeds"
        meta={buildLine()}
        href={props.build && links.build(props.build.id)}
      >
        <Show
          when={
            props.app && !(props.build && isGoing(props.build))
              ? props.run
              : undefined
          }
        >
          {(run) => <ActButton primary={lead() === 'build'} act={run()} />}
        </Show>
      </Row>
      <AddRunner open={joining()} onClose={() => setJoining(false)} />
    </Section>
  )
}
