// Every app as a table: what it is, how its last build went, its recent runs
// and the version its users have.
import type { Build } from '@oore/client/models'
import { createMemo, Show } from 'solid-js'
import { aboutApp, type AppLine } from '../data/apps'
import { statusWord } from '../data/build-cells'
import { buildState } from '../data/builds'
import { links } from '../data/links'
import { byApp, runMarks, runsLine } from '../data/strips'
import { nowSeconds, since } from '../data/time'
import { Badge, Lines, Mono, Strip, Table } from '../kit'

/** The runs one app's strip shows. */
const RUNS = 20
const NONE: ReadonlyArray<Build> = []

/** How the last build that ended went, and when that very build did. */
function LastBuild(props: { app: AppLine }) {
  const begun = () => props.app.project.last_build_at
  const rate = () => props.app.passed
  return (
    <Show when={props.app.last} fallback={begun() ? since(begun() ?? 0) : '–'}>
      {(last) => (
        <Lines
          sub={[
            since(last().at),
            rate() !== undefined &&
              `${Math.round((rate() ?? 0) * 100)}% succeeded`,
          ]
            .filter(Boolean)
            .join(' · ')}
          phone={{ under: [since(last().at)] }}
        >
          <Badge is={buildState(last().status)} text={statusWord(last())} />
        </Lines>
      )}
    </Show>
  )
}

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
              sub={aboutApp(project)}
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
          title: 'Last build',
          grow: 1.25,
          keep: true,
          sort: (a, b) => builtAt(b) - builtAt(a),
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
