// The machines that build: which are up, what each can take, and what
// stops one from building.
import type { Runner } from '@oore/client/models'
import {
  getInstancePreferencesOptions,
  listRunnersOptions,
} from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createEffect, Show } from 'solid-js'
import { known } from '../data/answer'
import { optional, scoped } from '../data/cache'
import { client } from '../data/client'
import { useGeneralActions } from '../data/general-actions'
import { links } from '../data/links'
import { can, seesEveryApp } from '../data/permissions'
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
import { useActionRunner } from './screen-helpers'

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
  const run = useActionRunner()
  const { pause } = useGeneralActions()
  const settings = useQuery(() =>
    optional(getInstancePreferencesOptions({ client: client() })),
  )
  const preferences = () => known(settings)?.preferences
  const paused = () => preferences()?.direct_macos_runner_paused ?? false
  const pausing = (): Act | undefined => {
    const now = preferences()
    if (!now || !seesEveryApp(session().role)) return undefined
    if (paused()) {
      return {
        verb: 'Resume builds',
        pending: pause.isPending,
        onAct: () =>
          void run.run(
            () => pause.mutate({ preferences: now, paused: false }),
            {
              done: 'Builds resumed',
              failed: 'Could not resume builds',
            },
          ),
      }
    }
    return {
      verb: 'Pause builds',
      pending: pause.isPending,
      onAct: () =>
        void run.confirmAndRun(
          {
            title: 'Pause builds?',
            consequence: 'New builds stay queued on every runner.',
            verb: 'Pause',
          },
          () => pause.mutate({ preferences: now, paused: true }),
          { done: 'Builds paused', failed: 'Could not pause builds' },
        ),
    }
  }
  const stuck = () => {
    if (paused()) return { is: 'need' as const, text: 'Builds are paused' }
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
      other={runners().length > 0 || paused() ? pausing() : undefined}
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
