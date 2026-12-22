// Apps as a table, the way Home and the Apps list both show them.
import type { Build } from '@oore/client/models'
import { createMemo, Show } from 'solid-js'
import type { AppLine } from '../data/apps'
import { buildState, buildTitle, outcome } from '../data/builds'
import { links } from '../data/links'
import { nowSeconds, since } from '../data/time'
import { byApp, runMarks, runsLine } from '../data/strips'
import { Bad, Strip, Table, type Column } from '../kit'

function Latest(props: { app: AppLine }) {
  const failed = () => {
    const latest = props.app.latest
    return latest && buildState(latest.status) === 'bad'
      ? outcome(latest, nowSeconds()).bad
      : undefined
  }
  return (
    <Show when={props.app.latest}>
      {(latest) => (
        <Show when={failed()} fallback={buildTitle(latest())}>
          {(how) => (
            <Bad>
              #{latest().build_number} {how().toLowerCase()}
            </Bad>
          )}
        </Show>
      )}
    </Show>
  )
}

/** The runs one app's strip shows. */
const RUNS = 16

function Runs(props: { builds: Array<Build> }) {
  const marks = createMemo(() => runMarks(props.builds, nowSeconds(), RUNS))
  return <Strip label={runsLine(props.builds, RUNS)} marks={marks()} />
}

type Columns = [Column<AppLine>, ...Array<Column<AppLine>>]

const columns = (runs: (app: AppLine) => Array<Build>): Columns => [
  { title: 'App', cell: (app) => app.project.name },
  { title: 'Latest build', grow: 2, cell: (app) => <Latest app={app} /> },
  { title: 'Live', cell: (app) => app.project.live_version ?? '' },
  { title: 'Last builds', cell: (app) => <Runs builds={runs(app)} /> },
  {
    title: 'Built',
    fit: true,
    keep: true,
    cell: (app) =>
      app.project.last_build_at ? since(app.project.last_build_at) : '',
  },
]

export function AppTable(props: {
  apps: Array<AppLine>
  /** Recent builds of every app, newest first. */
  builds: ReadonlyArray<Build>
}) {
  const runs = createMemo(() => byApp(props.builds))
  const drawn = columns((app) => runs().get(app.project.id) ?? [])
  return (
    <Table
      label="Apps"
      columns={drawn}
      items={props.apps}
      id={(app) => app.project.id}
      app={(app) => ({ id: app.project.id, name: app.project.name })}
      state={(app) => (app.status ? buildState(app.status) : 'none')}
      href={(app) => links.app(app.project.id)}
    />
  )
}
