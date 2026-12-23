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
  startedBy,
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
    <Lines sub={note()}>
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
  const lane = (build: Build) =>
    [build.context?.pipeline_name, build.workflow].filter(Boolean).join(' · ')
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
  const started = (build: Build) =>
    [startedBy(build), build.trigger_actor && people.named(build.trigger_actor)]
      .filter(Boolean)
      .join(' · ')
  const columns = (): [Column<Build>, ...Array<Column<Build>>] => {
    const where: Array<Column<Build>> =
      props.app === false
        ? props.pipeline === false
          ? []
          : [{ title: 'Pipeline', cell: lane }]
        : [
            {
              title: 'App',
              keep: true,
              cell: (build) => (
                <Lines sub={lane(build)}>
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
          <Lines sub={versionText(build)}>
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
      { title: 'Source', cell: from },
      {
        title: 'Run',
        spare: true,
        cell: (build) => (
          <Lines sub={platformsText(build)}>{ranText(build) ?? '–'}</Lines>
        ),
      },
      {
        title: 'Created',
        cell: (build) => (
          <Lines sub={started(build)}>{since(build.created_at)}</Lines>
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
