// Every app as a table: what it is, how its last build went, its recent runs
// and the version its users have.
import type { Build } from '@oore/client/models'
import { createMemo, Show } from 'solid-js'
import type { AppLine } from '../data/apps'
import { statusWord } from '../data/build-cells'
import { buildState } from '../data/builds'
import { links } from '../data/links'
import { platformName } from '../data/pipelines'
import { byApp, runMarks, runsLine } from '../data/strips'
import { nowSeconds, since } from '../data/time'
import { Badge, Lines, Mono, Strip, Table } from '../kit'

/** The runs one app's strip shows. */
const RUNS = 20
const NONE: ReadonlyArray<Build> = []

function LastBuild(props: { app: AppLine }) {
  const at = () => props.app.project.last_build_at
  const rate = () => props.app.passed
  return (
    <Show when={props.app.status} fallback={at() ? since(at() ?? 0) : '–'}>
      {(status) => (
        <Lines
          sub={[
            at() ? since(at() ?? 0) : undefined,
            rate() === undefined
              ? undefined
              : `${Math.round((rate() ?? 0) * 100)}% succeeded`,
          ]
            .filter(Boolean)
            .join(' · ')}
        >
          <Badge
            is={buildState(status())}
            text={statusWord({ status: status() })}
          />
        </Lines>
      )}
    </Show>
  )
}

export function AppRows(props: {
  apps: ReadonlyArray<AppLine>
  /** Recent builds of every app, newest first. */
  builds: ReadonlyArray<Build>
}) {
  const runs = createMemo(() => byApp(props.builds))
  const about = ({ project }: AppLine) =>
    [
      project.repository_full_name,
      project.platforms.map(platformName).join(', '),
      project.live_version && `Live ${project.live_version}`,
    ]
      .filter(Boolean)
      .join(' · ')
  return (
    <Table
      label="Apps"
      items={props.apps}
      id={(app) => app.project.id}
      href={(app) => links.app(app.project.id)}
      app={(app) => ({ id: app.project.id, name: app.project.name })}
      find={{
        label: 'Search apps',
        text: (app) => `${app.project.name} ${about(app)}`,
      }}
      columns={[
        {
          title: 'App',
          grow: 2,
          sort: (a, b) => a.project.name.localeCompare(b.project.name),
          cell: (app) => <Lines sub={about(app)}>{app.project.name}</Lines>,
        },
        {
          title: 'Last build',
          keep: true,
          sort: (a, b) =>
            (b.project.last_build_at ?? 0) - (a.project.last_build_at ?? 0),
          cell: (app) => <LastBuild app={app} />,
        },
        {
          title: 'Recent builds',
          cell: (app) => {
            const own = () => runs().get(app.project.id) ?? NONE
            return (
              <Strip
                label={runsLine(own(), RUNS)}
                marks={runMarks(own(), nowSeconds(), RUNS)}
              />
            )
          },
        },
        {
          title: 'Default branch',
          spare: true,
          cell: (app) => <Mono>{app.project.default_branch ?? '–'}</Mono>,
        },
        {
          title: 'Updated',
          sort: (a, b) => b.project.updated_at - a.project.updated_at,
          cell: (app) => since(app.project.updated_at),
        },
      ]}
    />
  )
}
