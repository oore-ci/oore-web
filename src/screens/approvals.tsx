// Calls from agents that wait for a person, then the ones already decided.
import type { ApprovalRequest } from '@oore/client/models'
import { listApprovalRequestsOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, createSignal, For, Show } from 'solid-js'
import {
  approvalState,
  askedBy,
  asker,
  callLine,
  decided,
  isWaiting,
} from '../data/approvals'
import { scoped } from '../data/cache'
import { client } from '../data/client'
import { links } from '../data/links'
import { nowSeconds, since } from '../data/time'
import {
  Button,
  Cause,
  Empty,
  Fold,
  Opened,
  Page,
  Row,
  Section,
  type App,
} from '../kit'
import { useDecision } from './approval-decision'

const MOST = 100

const appOf = (request: ApprovalRequest): App | undefined =>
  request.project_id && request.project_name
    ? { id: request.project_id, name: request.project_name }
    : undefined

type Decision = ReturnType<typeof useDecision>

function Ask(props: {
  request: ApprovalRequest
  open: boolean
  onToggle: () => void
  decision: Decision
}) {
  const request = () => props.request
  return (
    <Row
      state="need"
      app={appOf(request())}
      title={<a href={links.approval(request().id)}>{request().summary}</a>}
      meta={asker(request())}
      when={since(request().created_at)}
      open={
        <Show when={props.open}>
          <Opened
            line={askedBy(request(), nowSeconds())}
            acts={
              <Show when={request().can_decide}>
                <Button
                  primary
                  pending={props.decision.deciding() === request().id}
                  onClick={() => void props.decision.settle(request(), true)}
                >
                  Approve
                </Button>
                <Button
                  onClick={() => void props.decision.settle(request(), false)}
                >
                  Deny
                </Button>
              </Show>
            }
          >
            <Cause>{callLine(request())}</Cause>
          </Opened>
        </Show>
      }
    >
      <Fold
        of={request().summary}
        open={props.open}
        onToggle={() => props.onToggle()}
      />
    </Row>
  )
}

export default function Approvals() {
  const listed = useQuery(() =>
    scoped(
      listApprovalRequestsOptions({ client: client(), query: { limit: MOST } }),
    ),
  )
  const decision = useDecision()
  const all = (): Array<ApprovalRequest> => listed.data?.approval_requests ?? []
  const waiting = createMemo(() => all().filter(isWaiting))
  const recent = createMemo(() =>
    all().filter((request) => !isWaiting(request)),
  )

  // The oldest ask is open until another one is.
  const [opened, setOpened] = createSignal<string | undefined>(
    () => waiting()[0]?.id,
  )

  return (
    <Page
      title="Approvals"
      meta={waiting().length > 0 ? `${waiting().length} waiting` : undefined}
    >
      <Show
        when={all().length > 0}
        fallback={<Empty title="No agent has asked for approval" />}
      >
        <Show when={waiting().length > 0}>
          <Section title="Waiting" count={waiting().length}>
            <For each={waiting()} keyed={(request) => request.id}>
              {(request) => (
                <Ask
                  request={request()}
                  open={opened() === request().id}
                  onToggle={() =>
                    setOpened((now) =>
                      now === request().id ? undefined : request().id,
                    )
                  }
                  decision={decision}
                />
              )}
            </For>
          </Section>
        </Show>
        <Show when={recent().length > 0}>
          <Section title="Decided">
            <For each={recent()} keyed={(request) => request.id}>
              {(request) => (
                <Row
                  state={approvalState(request())}
                  app={appOf(request())}
                  title={request().summary}
                  meta={asker(request())}
                  href={links.approval(request().id)}
                >
                  {decided(request(), nowSeconds())}
                </Row>
              )}
            </For>
          </Section>
        </Show>
      </Show>
    </Page>
  )
}
