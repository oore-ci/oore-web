// Calls from agents that wait for a person, answered right here, then the
// ones already decided.
import type { ApprovalRequest } from '@oore/client/models'
import { listApprovalRequestsOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, For, Show } from 'solid-js'
import {
  approvalState,
  asker,
  isWaiting,
  settled,
  statusLabel,
} from '../data/approvals'
import { scoped } from '../data/cache'
import { client } from '../data/client'
import { links } from '../data/links'
import { usePeople } from '../data/people'
import { nowSeconds, since } from '../data/time'
import { Button, Empty, Page, Row, Section, stayNear } from '../kit'
import { useDecision } from './approval-decision'

const MOST = 100

export default function Approvals() {
  const listed = useQuery(() =>
    scoped(
      listApprovalRequestsOptions({ client: client(), query: { limit: MOST } }),
    ),
  )
  const all = (): Array<ApprovalRequest> => listed.data?.approval_requests ?? []
  const waiting = createMemo(() => all().filter(isWaiting))
  const past = createMemo(() => all().filter((each) => !isWaiting(each)))
  const decision = useDecision()
  const people = usePeople()
  const settle = async (request: ApprovalRequest, approve: boolean) => {
    const stay = stayNear()
    await decision.settle(request, approve)
    stay()
  }
  return (
    <Page title="Approvals">
      <Show
        when={all().length > 0}
        fallback={<Empty title="No agent has asked for approval" />}
      >
        <Section title="Waiting" count={waiting().length}>
          <For
            each={waiting()}
            keyed={(request) => request.id}
            fallback={<Empty title="Nothing waits for approval" />}
          >
            {(request) => {
              const pending = () => decision.deciding() === request().id
              return (
                <Row
                  title={request().summary}
                  meta={`${asker(request())} · asked ${since(request().created_at)}`}
                  href={links.approval(request().id)}
                >
                  <Show when={request().can_decide}>
                    <Button
                      pending={pending()}
                      onClick={() => void settle(request(), false)}
                    >
                      Deny
                    </Button>
                    <Button
                      pending={pending()}
                      onClick={() => void settle(request(), true)}
                    >
                      Approve
                    </Button>
                  </Show>
                </Row>
              )
            }}
          </For>
        </Section>
        <Show when={past().length > 0}>
          <Section title="Recent">
            <For each={past()} keyed={(request) => request.id}>
              {(request) => (
                <Row
                  title={request().summary}
                  meta={asker(request())}
                  href={links.approval(request().id)}
                  badge={{
                    is: approvalState(request()),
                    text: statusLabel(request()),
                  }}
                  when={settled(request(), nowSeconds(), people.named)}
                />
              )}
            </For>
          </Section>
        </Show>
      </Show>
    </Page>
  )
}
