// One build as a row, wherever a few of them are listed: its app and number,
// what it was built from, and how it stands over how long that took.
import type { Build } from '@oore/client/models'
import { createMemo } from 'solid-js'
import { hasBegun } from '../data/board'
import {
  branchOf,
  ranText,
  statusNote,
  statusWord,
  versionText,
} from '../data/build-cells'
import { appOf, isGoing, listState, personOf } from '../data/builds'
import { links } from '../data/links'
import { usePeople } from '../data/people'
import { since, thisSecond } from '../data/time'
import { Mono, Row, took } from '../kit'

export function BuildRow(props: {
  build: Build
  /** Left out where the list is already one app's. */
  app?: boolean
  /** Left out where the list is already one pipeline's. */
  pipeline?: boolean
}) {
  const people = usePeople()
  const app = () => (props.app === false ? undefined : appOf(props.build))
  const pipeline = () =>
    props.pipeline === false ? undefined : props.build.context?.pipeline_name
  const title = () => app()?.name ?? pipeline() ?? 'Build'
  const meta = createMemo(() => {
    const { build } = props
    const by = personOf(build)
    return [
      app() ? undefined : versionText(build),
      build.commit_title ?? (app() ? pipeline() : undefined),
      by && people.named(by),
      branchOf(build),
    ]
      .filter(Boolean)
      .join(' · ')
  })
  const when = () => {
    const { build } = props
    if (hasBegun(build)) {
      const ran = thisSecond() - (build.started_at ?? thisSecond())
      return `${took(Math.max(0, ran) * 1000)} so far`
    }
    if (isGoing(build)) return `queued ${since(build.queued_at)}`
    return [ranText(build), since(build.finished_at ?? build.updated_at)]
      .filter(Boolean)
      .join(' · ')
  }
  return (
    <Row
      app={app()}
      title={
        <>
          {title()} <Mono>#{props.build.build_number}</Mono>
        </>
      }
      meta={meta()}
      href={links.build(props.build.id)}
      badge={{
        is: listState(props.build),
        text: statusNote(props.build) ?? statusWord(props.build),
      }}
      when={when()}
    />
  )
}
