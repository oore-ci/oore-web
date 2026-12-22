// The machines that build: which are up, what each can take, and what
// stops one from building.
import type { Runner } from '@oore/client/models'
import { listRunnersOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { For, Show } from 'solid-js'
import { scoped } from '../data/cache'
import { client } from '../data/client'
import { links } from '../data/links'
import { can } from '../data/permissions'
import {
  fleet,
  loads,
  machine,
  runnerState,
  runnerStatus,
  runnerTrouble,
  unmatched,
} from '../data/runners'
import { session } from '../data/session'
import { nowSeconds } from '../data/time'
import { Copy, Empty, Meter, Page, Row, Section } from '../kit'

const MOST = 200
const INSTALL = '~/.oore/bin/oore install --profile runner'

/** What stops it, or else what it is doing. */
function standing(runner: Runner) {
  const trouble = runnerTrouble(runner)
  return {
    text: trouble ?? runnerStatus(runner, nowSeconds()),
    bad: trouble !== undefined && runnerState(runner) === 'bad',
  }
}

/** The load that says most about it: the disk, once it is short of room. */
function Fullest(props: { runner: Runner }) {
  const load = () => {
    const all = loads(props.runner)
    return all.find((one) => one.bad) ?? all[0]
  }
  return (
    <Show when={load()}>
      {(one) => (
        <Meter
          label={one().label}
          share={one().share}
          text={one().text}
          end={one().end}
          bad={one().bad}
        />
      )}
    </Show>
  )
}

export default function Runners() {
  const listed = useQuery(() =>
    scoped(
      listRunnersOptions({
        client: client(),
        query: { limit: MOST, sort: 'name', direction: 'asc' },
      }),
    ),
  )
  const runners = () => listed.data?.runners ?? []
  const stuck = () => {
    const what = listed.data ? unmatched(listed.data) : undefined
    return what ? { is: 'need' as const, text: what } : undefined
  }
  return (
    <Page
      title="Runners"
      meta={
        listed.data && listed.data.total > 0 ? fleet(listed.data) : undefined
      }
      state={stuck()}
    >
      <Show
        when={runners().length > 0}
        fallback={<Empty title="No runners connected" />}
      >
        <Section>
          <For each={runners()} keyed={(runner) => runner.id}>
            {(runner) => (
              <Row
                state={runnerState(runner())}
                title={runner().name}
                meta={machine(runner())}
                href={links.runner(runner().id)}
                drawing={<Fullest runner={runner()} />}
                end={standing(runner())}
              />
            )}
          </For>
        </Section>
      </Show>
      <Show when={can(session().role, 'runners:write')}>
        <Section title="Add a runner">
          <Row title="Run on the machine">
            <Copy value={INSTALL} label="Command" />
          </Row>
        </Section>
      </Show>
    </Page>
  )
}
