// Every app as a table: what it is, how its last build went, its recent runs
// and the version its users have. A fact a column.
import type { Build } from '@oore/client/models'
import { createMemo } from 'solid-js'
import { aboutApp, type AppLine } from '../data/apps'
import { statusWord } from '../data/build-cells'
import { buildState } from '../data/builds'
import { links } from '../data/links'
import { platformName } from '../data/pipelines'
import { byApp, runMarks, runsLine } from '../data/strips'
import { nowSeconds, since } from '../data/time'
import { Badge, Lines, Strip, Table } from '../kit'
import { pinItem } from './screen-helpers'

/** The runs one app's strip shows. */
const RUNS = 20
const NONE: ReadonlyArray<Build> = []

const rateOf = ({ passed }: AppLine) =>
  passed === undefined ? '–' : `${Math.round(passed * 100)}%`

/** Newest first: the build that ended last, or began where none has ended. */
const builtAt = (app: AppLine) => app.last?.at ?? app.project.last_build_at ?? 0

export function AppRows(props: {
  apps: ReadonlyArray<AppLine>
  /** Recent builds of every app, newest first. */
  builds: ReadonlyArray<Build>
  total?: number
}) {
  const runs = createMemo(() => byApp(props.builds))
  return (
    <Table
      label="Apps"
      items={props.apps}
      id={(app) => app.project.id}
      href={(app) => links.app(app.project.id)}
      app={(app) => ({ id: app.project.id, name: app.project.name })}
      total={props.total}
      menu={({ project }) => [
        pinItem({ title: project.name, href: links.app(project.id) }),
      ]}
      find={{
        label: 'Search apps',
        text: (app) => `${app.project.name} ${aboutApp(app.project)}`,
      }}
      columns={[
        {
          title: 'App',
          grow: 2,
          sort: (a, b) => a.project.name.localeCompare(b.project.name),
          cell: ({ project }) => (
            <Lines
              phone={{
                under: [
                  aboutApp({ ...project, repository_full_name: null }) ||
                    (project.repository_full_name ?? undefined),
                ],
              }}
            >
              {project.name}
            </Lines>
          ),
        },
        {
          title: 'Platforms',
          spare: true,
          cell: ({ project }) =>
            project.platforms.map(platformName).join(', ') || '–',
        },
        {
          title: 'Repository',
          spare: true,
          cut: true,
          grow: 1.5,
          // Its owner is mostly the same all the way down.
          cell: ({ project }) =>
            project.repository_full_name?.split('/').at(-1) ?? '–',
        },
        {
          title: 'Last build',
          keep: true,
          cell: (app) => {
            const { last } = app
            return last ? (
              <Lines phone={{ under: [since(last.at)] }}>
                <Badge is={buildState(last.status)} text={statusWord(last)} />
              </Lines>
            ) : (
              '–'
            )
          },
        },
        {
          title: 'Built',
          sort: (a, b) => builtAt(b) - builtAt(a),
          cell: (app) => (builtAt(app) ? since(builtAt(app)) : 'Never'),
        },
        {
          title: 'Success rate',
          sort: (a, b) => (a.passed ?? -1) - (b.passed ?? -1),
          cell: rateOf,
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
          title: 'Live',
          cell: ({ project }) => project.live_version ?? '–',
        },
      ]}
    />
  )
}
