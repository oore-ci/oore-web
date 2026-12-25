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
  Button,
  Copy,
  Empty,
  Lines,
  Mono,
  Page,
  Row,
  Section,
  Table,
  useOverlays,
  type Column,
} from '../kit'

const INSTALL = 'curl -fsSL https://oore.build/install | bash'
const MAC = '~/.oore/bin/oore install --profile runner'
/** The installer sets up a service on a Mac only, so Linux asks for its own. */
const linux = (origin: string) =>
  [
    `~/.oore/bin/oore runner register --daemon-url ${origin} --token <token>`,
    '~/.oore/bin/oore runner install-service',
  ].join(' && ')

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
      <Show when={can(session().role, 'runners:write')}>
        <Section title="Add a runner">
          <Row title="Install Oore on the machine">
            <Copy value={INSTALL} label="Command" />
          </Row>
          <Row title="Make a token for it">
            <Button href={links.newRunnerToken()}>Create token</Button>
          </Row>
          <Row title="On a Mac, it asks for the token">
            <Copy value={MAC} label="Command for a Mac" />
          </Row>
          <Row title="On Linux, put the token in">
            <Copy
              value={linux(session().instance.baseUrl)}
              label="Command for Linux"
            />
          </Row>
        </Section>
      </Show>
    </Page>
  )
}
