// The machines that build: which are up, what each can take, and what
// stops one from building.
import type { Runner } from '@oore/client/models'
import { listRunnersOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createEffect, createSignal, Show } from 'solid-js'
import { scoped } from '../data/cache'
import { client } from '../data/client'
import { links } from '../data/links'
import { can } from '../data/permissions'
import {
  ALL_RUNNERS,
  allLabels,
  cameUp,
  canBuild,
  fleet,
  loads,
  machine,
  RUNNER_LOOK,
  runnerTrouble,
  runnerWord,
  unmatched,
} from '../data/runners'
import { session } from '../data/session'
import { since } from '../data/time'
import {
  Bad,
  Badge,
  Empty,
  Lines,
  Mono,
  Page,
  Table,
  useOverlays,
  type Act,
  type Column,
} from '../kit'
import { AddRunner } from './add-runner'
import { useAskedToAdd } from './reactive-hooks'

/** What this machine can build, and what it lacks. */
function Builds(props: { runner: Runner }) {
  return (
    <Lines sub={runnerTrouble(props.runner)}>{canBuild(props.runner)}</Lines>
  )
}

const COLUMNS: [Column<Runner>, ...Array<Column<Runner>>] = [
  {
    title: 'Name',
    grow: 2,
    cell: (runner) => <Lines sub={machine(runner)}>{runner.name}</Lines>,
    sort: (a, b) => a.name.localeCompare(b.name),
  },
  {
    title: 'Status',
    keep: true,
    cell: (runner) => (
      <Lines sub={runner.last_heartbeat_at && since(runner.last_heartbeat_at)}>
        <Badge is={RUNNER_LOOK[runner.status]} text={runnerWord(runner)} />
      </Lines>
    ),
  },
  {
    title: 'Load',
    grow: 2,
    cell: (runner) => {
      const disk = () => loads(runner).find((load) => load.label === 'Disk')
      const text = () => disk()?.end
      return (
        <Lines
          sub={
            <Show when={disk()?.bad} fallback={text()}>
              <Bad>{text()}</Bad>
            </Show>
          }
        >
          {loads(runner)
            .filter((load) => load.label !== 'Disk')
            .map((load) => `${load.label} ${load.text}`)
            .join(' · ') || 'No recent data'}
        </Lines>
      )
    },
  },
  { title: 'Can build', grow: 2, cell: (runner) => <Builds runner={runner} /> },
  {
    title: 'Labels',
    grow: 2,
    cell: (runner) => <Mono>{allLabels(runner)}</Mono>,
  },
]

export default function Runners() {
  const listed = useQuery(() =>
    scoped(listRunnersOptions({ client: client(), query: ALL_RUNNERS })),
  )
  const runners = () => listed.data?.runners ?? []
  const overlays = useOverlays()
  createEffect(
    () =>
      listed.data?.runners.map(({ id, name, status }) => ({
        id,
        name,
        status,
      })),
    (now, before) => {
      if (!now || !before) return
      for (const line of cameUp(before, now)) overlays.notify(line)
    },
  )
  const [adding, setAdding] = createSignal(false)
  const adds = () => can(session().role, 'runners:write')
  useAskedToAdd(() => setAdding(adds()))
  const add = (): Act | undefined =>
    adds()
      ? { verb: 'Add runner', icon: 'plus', onAct: () => void setAdding(true) }
      : undefined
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
      action={runners().length > 0 ? add() : undefined}
    >
      <Show
        when={runners().length > 0}
        fallback={<Empty title="No runners connected" action={add()} />}
      >
        <Table
          label="Runners"
          columns={COLUMNS}
          items={runners()}
          id={(runner) => runner.id}
          href={(runner) => links.runner(runner.id)}
          find={{
            label: 'Search runners',
            text: (runner) =>
              `${runner.name} ${machine(runner)} ${allLabels(runner)}`,
          }}
          total={listed.data?.total}
        />
      </Show>
      <AddRunner open={adding()} onClose={() => setAdding(false)} />
    </Page>
  )
}
