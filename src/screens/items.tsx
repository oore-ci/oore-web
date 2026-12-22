// The rows of every list that opens things beside itself: a build, a
// release, a call that waits for a person, and anything that needs one.
import type { ApprovalRequest, Build, Release } from '@oore/client/models'
import { useLocation } from '@solidjs/router'
import { createMemo } from 'solid-js'
import { approvalState, asker, decided, isWaiting } from '../data/approvals'
import { buildLine } from '../data/board'
import { appOf, buildName, listState } from '../data/builds'
import { dismiss } from '../data/dismissed'
import { links } from '../data/links'
import type { Need } from '../data/needs'
import { releaseDial, releaseSays } from '../data/releases'
import { nowSeconds, since } from '../data/time'
import { Item } from '../kit'

const NONE: ReadonlyArray<Build> = []

/** Where a row leads, and whether that is what stands beside the list. */
function useOpens(href: () => string | undefined) {
  const location = useLocation()
  const to = createMemo(() => {
    const own = href()
    return own && links.beside(location.pathname, own)
  })
  return { to, on: () => location.pathname === to()?.split('?')[0] }
}

export function BuildItem(props: {
  build: Build
  /** Builds that ended, to know how long this one has left. */
  known?: ReadonlyArray<Build>
  /** What the list is narrowed to, kept while its rows are opened. */
  search?: string
}) {
  const opens = useOpens(() => links.build(props.build.id))
  const line = createMemo(() =>
    buildLine(props.build, props.known ?? NONE, nowSeconds()),
  )
  const at = () =>
    props.build.finished_at ?? props.build.started_at ?? props.build.queued_at
  return (
    <Item
      href={`${opens.to()}${props.search ?? ''}`}
      on={opens.on()}
      app={appOf(props.build)}
      state={listState(props.build)}
      share={line().share}
      title={buildName(props.build)}
      meta={line().text}
      when={since(at())}
    />
  )
}

export function ReleaseItem(props: { release: Release }) {
  const opens = useOpens(() => links.release(props.release.id))
  const says = createMemo(() => releaseSays(props.release, nowSeconds()))
  return (
    <Item
      href={opens.to()}
      on={opens.on()}
      app={{
        id: props.release.project_id,
        name: props.release.project_name ?? 'App',
      }}
      state={releaseDial(props.release)}
      share={props.release.rollout_fraction}
      title={says().title}
      meta={says().meta}
      when={since(props.release.updated_at)}
    />
  )
}

export function ApprovalItem(props: { request: ApprovalRequest }) {
  const opens = useOpens(() => links.approval(props.request.id))
  const app = () =>
    props.request.project_id && props.request.project_name
      ? { id: props.request.project_id, name: props.request.project_name }
      : undefined
  return (
    <Item
      href={opens.to()}
      on={opens.on()}
      app={app()}
      state={approvalState(props.request)}
      title={props.request.summary}
      meta={
        isWaiting(props.request)
          ? asker(props.request)
          : decided(props.request, nowSeconds())
      }
      when={since(props.request.created_at)}
    />
  )
}

export function NeedItem(props: { need: Need }) {
  const opens = useOpens(() => props.need.href)
  const act = () => {
    const { note } = props.need
    return note ? { verb: 'Dismiss', onAct: () => dismiss(note) } : undefined
  }
  return (
    <Item
      href={opens.to()}
      on={opens.on()}
      app={props.need.app}
      state={props.need.is}
      title={props.need.here ?? props.need.title}
      meta={[props.need.app?.name, props.need.meta].filter(Boolean).join(', ')}
      when={props.need.at ? since(props.need.at) : undefined}
      act={act()}
    />
  )
}
