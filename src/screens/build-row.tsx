// One build as a row, the way every list of builds shows it: one line, its
// steps drawn, and in red where it stopped.
import type { Build } from '@oore/client/models'
import { createMemo } from 'solid-js'
import { buildLine, ran } from '../data/board'
import { appOf, isGoing, listState, outcome, personOf } from '../data/builds'
import { links } from '../data/links'
import { nowSeconds, since } from '../data/time'
import { Row, Ticks } from '../kit'

const NONE: ReadonlyArray<Build> = []

export function BuildRow(props: {
  build: Build
  /** Left out where the list is already one app's. */
  app?: boolean
  /** Left out where the list is already one pipeline's. */
  pipeline?: boolean
  /** Builds that ended, to know how long this one has left. */
  known?: ReadonlyArray<Build>
}) {
  const app = () => (props.app === false ? undefined : appOf(props.build))
  const pipeline = () => props.build.context?.pipeline_name
  const title = () =>
    props.build.commit_title ??
    pipeline() ??
    `Build #${props.build.build_number}`
  const meta = () =>
    [
      app()?.name,
      props.pipeline === false || title() === pipeline()
        ? undefined
        : pipeline(),
    ]
      .filter(Boolean)
      .join(' · ')
  const steps = createMemo(() => ran(props.build))
  const end = createMemo(() => {
    const now = nowSeconds()
    const { bad } = outcome(props.build, now)
    if (!isGoing(props.build) && bad) return { text: bad, bad: true }
    const line = buildLine(props.build, props.known ?? NONE, now).text
    const [how] = line.slice(line.indexOf(', ') + 2).split(' · ')
    return { text: `${how[0].toUpperCase()}${how.slice(1)}` }
  })
  return (
    <Row
      dense
      state={listState(props.build)}
      tag={`#${props.build.build_number}`}
      app={app()}
      title={title()}
      meta={meta()}
      href={links.build(props.build.id)}
      who={personOf(props.build)}
      drawing={<Ticks label={`${steps().length} steps`} steps={steps()} />}
      end={end()}
      when={since(
        props.build.finished_at ??
          props.build.started_at ??
          props.build.queued_at,
      )}
    />
  )
}
