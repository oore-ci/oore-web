// Builds as a table: which one, how it went, what it was built from, how long
// it ran and who started it. A fact a column; the build's page has the rest.
import type { Build } from '@oore/client/models'
import { createMemo } from 'solid-js'
import type { JSX } from '@solidjs/web'
import {
  branchOf,
  laneOf,
  starter,
  statusNote,
  statusWord,
  versionText,
} from '../data/build-cells'
import { listState, ranText } from '../data/builds'
import { links } from '../data/links'
import { usePeople } from '../data/people'
import { since } from '../data/time'
import { Badge, Lines, Mono, Table, type Column, type Finder } from '../kit'
import { joinMeta } from '../data/words'

function Status(props: { build: Build }) {
  return (
    <Lines phone={{ under: [since(props.build.created_at)] }}>
      <Badge
        is={listState(props.build)}
        text={statusNote(props.build) ?? statusWord(props.build)}
      />
    </Lines>
  )
}

export function BuildTable(props: {
  builds: ReadonlyArray<Build>
  /** False where every build is the same app's. */
  app?: boolean
  /** False where every build is the same pipeline's. */
  pipeline?: boolean
  search?: Finder
  tools?: JSX.Element
  total?: number
  nothing?: string
  children?: JSX.Element
}) {
  const people = usePeople()
  const columns = createMemo((): [Column<Build>, ...Array<Column<Build>>] => {
    const one = props.app === false
    const where: Array<Column<Build>> = [
      ...(one
        ? [
            {
              title: 'Version',
              spare: true,
              has: (build: Build) => Boolean(build.version_name),
              cell: (build: Build) => versionText(build) ?? '–',
            },
          ]
        : [
            {
              title: 'App',
              cut: true,
              grow: 1.25,
              cell: (build: Build) => build.context?.project_name ?? 'App',
            },
          ]),
      ...(props.pipeline === false
        ? []
        : [
            {
              title: 'Pipeline',
              cut: true,
              grow: 1.25,
              spare: !one,
              cell: (build: Build) => build.context?.pipeline_name ?? '–',
            },
          ]),
      ...(one
        ? [
            {
              title: 'Workflow',
              spare: true,
              cut: true,
              has: (build: Build) => Boolean(build.workflow),
              cell: (build: Build) => build.workflow ?? '–',
            },
          ]
        : []),
    ]
    return [
      {
        title: 'Build',
        fit: true,
        cell: (build) => (
          <Lines
            phone={{
              beside:
                props.app === false
                  ? undefined
                  : (build.context?.project_name ?? undefined),
              under: [
                build.commit_title ?? undefined,
                joinMeta(
                  props.pipeline === false ? undefined : laneOf(build),
                  branchOf(build),
                ),
              ],
            }}
          >
            <Mono>#{build.build_number}</Mono>
          </Lines>
        ),
      },
      ...where,
      {
        title: 'Status',
        keep: true,
        cell: (build) => <Status build={build} />,
      },
      {
        title: 'Commit',
        cut: true,
        grow: 2,
        cell: (build) => build.commit_title ?? '–',
      },
      {
        title: 'Branch',
        spare: true,
        cut: true,
        cell: (build) => branchOf(build) ?? '–',
      },
      {
        title: 'Duration',
        spare: true,
        cell: (build) => ranText(build) ?? '–',
      },
      {
        title: 'Started by',
        spare: true,
        cut: true,
        cell: (build) => starter(build, people.named),
      },
      { title: 'Created', cell: (build) => since(build.created_at) },
    ]
  })
  return (
    <Table
      label="Builds"
      columns={columns()}
      items={props.builds}
      id={(build) => build.id}
      href={(build) => links.build(build.id)}
      search={props.search}
      tools={props.tools}
      total={props.total}
      nothing={props.nothing}
    >
      {props.children}
    </Table>
  )
}
