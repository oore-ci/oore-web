// Calls from agents that wait for a person, then the ones already decided,
// with the one you are on open beside them.
import type { ApprovalRequest } from '@oore/client/models'
import { listApprovalRequestsOptions } from '@oore/client/solid-query'
import { useLocation } from '@solidjs/router'
import type { JSX } from '@solidjs/web'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, For, Show } from 'solid-js'
import { isWaiting } from '../data/approvals'
import { scoped } from '../data/cache'
import { client } from '../data/client'
import { links } from '../data/links'
import { Browse, Empty, Group } from '../kit'
import { ApprovalItem } from './items'
import { useOpenFirst } from './open-first'

const MOST = 100

function Requests(props: { title: string; requests: Array<ApprovalRequest> }) {
  return (
    <Show when={props.requests.length > 0}>
      <Group title={props.title}>
        <For each={props.requests} keyed={(request) => request.id}>
          {(request) => <ApprovalItem request={request()} />}
        </For>
      </Group>
    </Show>
  )
}

export default function Approvals(props: { children?: JSX.Element }) {
  const location = useLocation()
  const listed = useQuery(() =>
    scoped(
      listApprovalRequestsOptions({ client: client(), query: { limit: MOST } }),
    ),
  )
  const all = (): Array<ApprovalRequest> => listed.data?.approval_requests ?? []
  const waiting = createMemo(() => all().filter(isWaiting))
  const past = createMemo(() => all().filter((each) => !isWaiting(each)))
  const open = () => location.pathname !== links.approvals()
  useOpenFirst(open, () => {
    const first = waiting()[0] ?? past()[0]
    return first && links.approval(first.id)
  })
  return (
    <Browse
      title="Approvals"
      href={links.approvals()}
      open={open()}
      list={
        <Show
          when={all().length > 0}
          fallback={<Empty title="No agent has asked for approval" />}
        >
          <Requests title="Waiting" requests={waiting()} />
          <Requests title="Decided" requests={past()} />
        </Show>
      }
    >
      {props.children}
    </Browse>
  )
}
