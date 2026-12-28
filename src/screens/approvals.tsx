// What waits for a yes: builds and releases, which are answered on their own
// page, and calls from agents, answered right here. Then those decided.
import type { ApprovalRequest } from '@oore/client/models'
import { listApprovalRequestsOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, For, Show } from 'solid-js'
import { answer } from '../data/answer'
import { askedOf } from '../data/approval-subject'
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
import { approvalNeeds } from '../data/needs'
import { useEveryRelease, useInbox } from '../data/use-needs'
import { Button, Empty, Page, Row, Section, stayNear } from '../kit'
import { NeedRows } from './need-rows'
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
  const inbox = useInbox()
  /** Builds and releases that wait for this person. */
  const own = createMemo(() => approvalNeeds(answer(inbox)?.items ?? []))
  const count = () => own().length + waiting().length
  const sent = useEveryRelease()
  const says = (request: ApprovalRequest) =>
    askedOf(request, answer(sent)?.releases ?? [])
  /** The app is named once, in what is asked where that is known. */
  const from = (request: ApprovalRequest) =>
    says(request) === request.summary ? asker(request) : request.token_name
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
        when={all().length + own().length > 0}
        fallback={<Empty title="Nothing waits for approval" />}
      >
        <Section title="Waiting" count={count()}>
          <NeedRows needs={own()} />
          <For
            each={waiting()}
            keyed={(request) => request.id}
            fallback={
              <Show when={own().length === 0}>
                <Empty title="Nothing waits for approval" />
              </Show>
            }
          >
            {(request) => {
              const pending = () => decision.deciding() === request().id
              return (
                <Row
                  title={says(request())}
                  meta={`${from(request())} · asked ${since(request().created_at)}`}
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
                  title={says(request())}
                  meta={from(request())}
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
