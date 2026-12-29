// One call an agent is waiting to make: what it is, what it would send,
// and what it answered once it ran.
import type { ApprovalRequest } from '@oore/client/models'
import { getApprovalRequestOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { Show } from 'solid-js'
import {
  abilityLabel,
  answered,
  approvalState,
  isWaiting,
  ran,
  sends,
  settled,
  statusLabel,
} from '../data/approvals'
import { buildName, listState } from '../data/builds'
import { scoped } from '../data/cache'
import { client } from '../data/client'
import { useSubject } from '../data/use-approval-subject'
import { links } from '../data/links'
import { usePeople } from '../data/people'
import { releaseDial, releaseSays } from '../data/releases'
import { nowSeconds, since } from '../data/time'
import { Log, Page, Row, Section, type Act, type Fact } from '../kit'
import { useDecision } from './approval-decision'
import { DetailRoute } from './detail-route'
import { Person } from './person'
import { joinMeta } from '../data/words'

/** The release, build or pipeline the call would touch, as it is now. */
function Subject(props: { of: ReturnType<typeof useSubject> }) {
  return (
    <>
      <Show when={props.of.release()}>
        {(release) => (
          <Section title="Current release">
            <Row
              state={releaseDial(release(), nowSeconds())}
              share={release().rollout_fraction}
              title={releaseSays(release(), nowSeconds()).title}
              meta={releaseSays(release(), nowSeconds()).meta}
              href={links.release(release().id)}
              when={since(release().updated_at)}
            />
          </Section>
        )}
      </Show>
      <Show when={props.of.build()}>
        {(build) => (
          <Section title="Build">
            <Row
              state={listState(build())}
              title={buildName(build())}
              meta={joinMeta(build().branch, build().context?.pipeline_name)}
              href={links.build(build().id)}
              when={since(build().queued_at)}
            />
          </Section>
        )}
      </Show>
      <Show when={props.of.pipeline()}>
        {(pipeline) => (
          <Section title="Pipeline">
            <Row
              title={pipeline().name}
              href={links.pipeline(pipeline().project_id, pipeline().id)}
            />
          </Section>
        )}
      </Show>
    </>
  )
}

function ApprovalPage(props: { request: ApprovalRequest }) {
  const decision = useDecision()
  const people = usePeople()
  const subject = useSubject(() => props.request)
  const request = () => props.request
  const decides = () => isWaiting(request()) && request().can_decide === true

  const facts = (): Array<Fact> => {
    const appId = request().project_id
    const app = appId ? links.app(appId) : undefined
    return [
      { label: 'Needs', value: abilityLabel(request()) },
      { label: 'Token', value: request().token_name },
      {
        label: 'Owner',
        value: <Person email={request().requested_by_email} />,
      },
      ...(request().project_name
        ? [
            {
              label: 'App',
              value: app ? (
                <a href={app}>{request().project_name}</a>
              ) : (
                request().project_name
              ),
            },
          ]
        : []),
    ]
  }
  const action = (): Act | undefined =>
    decides()
      ? {
          verb: 'Approve',
          pending: decision.deciding() === request().id,
          onAct: () => void decision.settle(request(), true, subject.title()),
        }
      : undefined
  const deny = (): Act | undefined =>
    decides()
      ? {
          verb: 'Reject',
          onAct: () => void decision.settle(request(), false),
        }
      : undefined
  const waitsFor = () =>
    isWaiting(request()) && !request().can_decide
      ? 'For someone who may do this'
      : settled(request(), nowSeconds(), people.named)

  return (
    <Page
      title={subject.title()}
      crumbs={[{ title: 'Approvals', href: links.approvals() }]}
      why={subject.reason()}
      state={{
        is: approvalState(request()),
        text: statusLabel(request()),
        meta: waitsFor(),
      }}
      about="Request"
      facts={facts()}
      action={action()}
      other={deny()}
    >
      <Subject of={subject} />
      <Show when={sends(request()).length > 0}>
        <Log
          of={`${request().id}:sends`}
          title={`${request().method} ${request().path}`}
          state="none"
          lines={sends(request())}
        />
      </Show>
      <Show when={request().result}>
        {(result) => (
          <Log
            of={`${request().id}:answer`}
            title={`Answered HTTP ${result().status}`}
            state={ran(request()) ? 'ok' : 'bad'}
            lines={answered(request())}
          />
        )}
      </Show>
    </Page>
  )
}

export default function ApprovalScreen() {
  return (
    <DetailRoute
      param="approvalId"
      ask={(approvalId) =>
        useQuery(() =>
          scoped(
            getApprovalRequestOptions({
              client: client(),
              path: { approval_request_id: approvalId },
            }),
          ),
        )
      }
    >
      {(request) => <ApprovalPage request={request()} />}
    </DetailRoute>
  )
}
