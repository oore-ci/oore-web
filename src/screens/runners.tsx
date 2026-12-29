// The machines that build: which are up, what each can take, and what
// stops one from building.
import type { Runner } from '@oore/client/models'
import { listRunnersOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createEffect, Show } from 'solid-js'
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
  missingTools,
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

/** How busy one part of a machine is. */
const load = (label: 'CPU' | 'Memory'): Column<Runner> => ({
  title: label,
  spare: true,
  cell: (runner) =>
    loads(runner).find((each) => each.label === label)?.text ?? '–',
})
const diskOf = (runner: Runner) =>
  loads(runner).find((each) => each.label === 'Disk')

const COLUMNS: [Column<Runner>, ...Array<Column<Runner>>] = [
  {
    title: 'Name',
    grow: 1.5,
    cell: (runner) => (
      <Lines phone={{ under: [runnerTrouble(runner) ?? machine(runner)] }}>
        {runner.name}
      </Lines>
    ),
    sort: (a, b) => a.name.localeCompare(b.name),
  },
  {
    title: 'Status',
    keep: true,
    cell: (runner) => (
      <Badge is={RUNNER_LOOK[runner.status]} text={runnerWord(runner)} />
    ),
  },
  {
    title: 'Problem',
    has: (runner) => missingTools(runner) !== undefined,
    cell: (runner) => missingTools(runner) ?? '–',
  },
  {
    title: 'Last seen',
    cell: (runner) =>
      runner.last_heartbeat_at ? since(runner.last_heartbeat_at) : 'Never',
  },
  {
    title: 'Platforms',
    cell: (runner) => (runner.status === 'offline' ? '–' : canBuild(runner)),
  },
  load('CPU'),
  load('Memory'),
  {
    title: 'Disk',
    cell: (runner) => (
      <Show when={diskOf(runner)?.bad} fallback={diskOf(runner)?.end ?? '–'}>
        <Bad>{diskOf(runner)?.end}</Bad>
      </Show>
    ),
  },
  {
    title: 'Labels',
    grow: 1.5,
    cut: true,
    spare: true,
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
  const adds = () => can(session().role, 'runners:write')
  const add = (): Act | undefined =>
    adds()
      ? { verb: 'Add runner', icon: 'plus', href: links.addRunner() }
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
    </Page>
  )
}
