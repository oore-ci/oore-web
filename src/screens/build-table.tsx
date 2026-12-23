// Builds as a table: which one, how it went, what it was built from, how long
// it ran and who started it.
import type { Build } from '@oore/client/models'
import { Show } from 'solid-js'
import type { JSX } from '@solidjs/web'
import {
  branchOf,
  platformsText,
  ranText,
  shortSha,
  laneOf,
  startedLine,
  statusNote,
  statusWord,
  versionText,
} from '../data/build-cells'
import { listState } from '../data/builds'
import { links } from '../data/links'
import { usePeople } from '../data/people'
import { since } from '../data/time'
import { Badge, Lines, Mono, Table, type Column, type Finder } from '../kit'

function Status(props: { build: Build }) {
  const held = () => listState(props.build)
  const note = () => statusNote(props.build)
  return (
    <Lines
      sub={note()}
      phone={{ under: [note(), since(props.build.created_at)] }}
    >
      <Badge
        is={note() && held() !== 'skip' ? 'wait' : held()}
        text={statusWord(props.build)}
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
  const from = (build: Build) => {
    const by = build.commit_author
    return (
      <Lines
        sub={
          build.commit_title && (
            <>
              {branchOf(build)}
              <Show when={shortSha(build)}>
                {(sha) => (
                  <>
                    {' · '}
                    <Mono>{sha()}</Mono>
                  </>
                )}
              </Show>
              <Show when={by}>{(who) => <> · {people.named(who())}</>}</Show>
            </>
          )
        }
      >
        {build.commit_title ?? branchOf(build) ?? '–'}
      </Lines>
    )
  }
  const columns = (): [Column<Build>, ...Array<Column<Build>>] => {
    const where: Array<Column<Build>> =
      props.app === false
        ? props.pipeline === false
          ? []
          : [{ title: 'Pipeline', cell: laneOf }]
        : [
            {
              title: 'App',
              grow: 1.25,
              cell: (build) => (
                <Lines sub={laneOf(build)}>
                  {build.context?.project_name ?? 'App'}
                </Lines>
              ),
            },
          ]
    return [
      {
        title: 'Build',
        fit: true,
        cell: (build) => (
          <Lines
            sub={versionText(build)}
            phone={{
              beside:
                props.app === false
                  ? undefined
                  : (build.context?.project_name ?? undefined),
              under: [
                build.commit_title ?? undefined,
                [
                  props.pipeline === false ? undefined : laneOf(build),
                  branchOf(build),
                ]
                  .filter(Boolean)
                  .join(' · '),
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
      { title: 'Source', grow: 2, cell: from },
      {
        title: 'Run',
        spare: true,
        grow: 0.75,
        cell: (build) => (
          <Lines sub={platformsText(build)}>{ranText(build) ?? '–'}</Lines>
        ),
      },
      {
        title: 'Created',
        grow: 1.25,
        cell: (build) => (
          <Lines sub={startedLine(build, people.named)}>
            {since(build.created_at)}
          </Lines>
        ),
      },
    ]
  }
  // Which columns there are is settled by the page the table is on.
  const drawn = columns()
  return (
    <Table
      label="Builds"
      columns={drawn}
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
