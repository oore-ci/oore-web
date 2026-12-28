// What waits for a yes, each answered right here: builds, and calls from
// agents. A release is answered on its own page. Then those decided.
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
import { useBuildActions } from '../data/build-actions'
import { approvalNeeds, type Need } from '../data/needs'
import { useEveryRelease, useInbox } from '../data/use-needs'
import { joinMeta } from '../data/words'
import { Button, Empty, Page, Row, Section, stayNear } from '../kit'
import { useDecision } from './approval-decision'
import { useActionRunner } from './screen-helpers'

const MOST = 100

/** A build that waits for this person, or the way to a release that does. */
function OwnRow(props: { need: Need }) {
  const actions = useBuildActions(() => props.need.buildId ?? '')
  const runner = useActionRunner()
  const pending = () => actions.approve.isPending || actions.reject.isPending
  const approve = async () => {
    const stay = stayNear()
    await runner.run(() => actions.approve.mutate(), {
      done: 'Approved. The build starts.',
      failed: 'Could not approve the build',
    })
    stay()
  }
  const reject = async () => {
    const stay = stayNear()
    await runner.confirmAndRun(
      {
        title: 'Reject this build?',
        consequence: 'It ends without running.',
        verb: 'Reject',
      },
      () => actions.reject.mutate(''),
      { done: 'Rejected', failed: 'Could not reject the build' },
    )
    stay()
  }
  return (
    <Row
      app={props.need.app}
      title={props.need.title}
      meta={joinMeta(props.need.meta, props.need.at && since(props.need.at))}
      href={props.need.href}
    >
      <Show
        when={props.need.buildId}
        fallback={<Button href={props.need.href}>Review</Button>}
      >
        <Button pending={pending()} onClick={() => void reject()}>
          Reject
        </Button>
        <Button pending={pending()} onClick={() => void approve()}>
          Approve
        </Button>
      </Show>
    </Row>
  )
}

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
    await decision.settle(request, approve, says(request))
    stay()
  }
  return (
    <Page title="Approvals">
      <Show
        when={all().length + own().length > 0}
        fallback={<Empty title="Nothing waits for approval" />}
      >
        <Section title="Waiting" count={count()}>
          <For each={own()} keyed={(need) => need.key}>
            {(need) => <OwnRow need={need()} />}
          </For>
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
