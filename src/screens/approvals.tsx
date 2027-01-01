// What waits for a yes, each answered right here: builds, and calls from
// agents. A release is answered on its own page. Then those decided.
import type { ApprovalRequest } from '@oore/client/models'
import { listApprovalRequestsOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, Show } from 'solid-js'
import { answer } from '../data/answer'
import { askedOf } from '../data/approval-subject'
import {
  approvalState,
  isWaiting,
  statusLabel,
  withoutApp,
} from '../data/approvals'
import { scoped } from '../data/cache'
import { client } from '../data/client'
import { links } from '../data/links'
import { usePeople } from '../data/people'
import { nowSeconds, span } from '../data/time'
import { joinMeta } from '../data/words'
import { useBuildActions } from '../data/build-actions'
import { approvalNeeds, type Need } from '../data/needs'
import { useEveryRelease, useInbox } from '../data/use-needs'
import {
  Badge,
  Button,
  Empty,
  Lines,
  Page,
  Section,
  stayNear,
  Table,
  When,
  type Column,
} from '../kit'
import { useDecision } from './approval-decision'
import { useActionRunner } from './screen-helpers'

const MOST = 100

const timeLeft = (until: number) => Math.max(0, until - nowSeconds())

/** The answers to a build that waits, or the way to a release that does. */
function OwnActs(props: { need: Need }) {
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
  )
}

/** What waits, whoever asked: a build, a release or a call from an agent. */
interface Waiting {
  id: string
  title: string
  app: string | undefined
  by: string | undefined
  at: number | undefined
  /** When an agent's call is dropped. */
  until?: number
  href: string | undefined
  need?: Need
  request?: ApprovalRequest
}

const WAITING: [Column<Waiting>, ...Array<Column<Waiting>>] = [
  {
    title: 'Request',
    grow: 2,
    cell: (row) => (
      <Lines phone={{ under: [row.app, row.by] }}>{row.title}</Lines>
    ),
  },
  { title: 'App', cut: true, cell: (row) => row.app ?? '–' },
  {
    title: 'Asked by',
    cut: true,
    has: (row) => row.by !== undefined,
    cell: (row) => row.by ?? '–',
  },
  { title: 'Asked', cell: (row) => (row.at ? <When at={row.at} /> : '–') },
  {
    title: 'Expires',
    spare: true,
    has: (row) => row.until !== undefined,
    cell: (row) => (row.until ? `in ${span(timeLeft(row.until))}` : '–'),
  },
]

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
  const sent = useEveryRelease()
  const says = (request: ApprovalRequest) =>
    askedOf(request, answer(sent)?.releases ?? [])
  const rows = createMemo((): Array<Waiting> => [
    ...own().map((need) => ({
      id: need.key,
      title: joinMeta(
        (need.here ?? need.title).replace(/ waits for your approval$/, ''),
        need.meta,
      ),
      app: need.app?.name,
      // The inbox does not say who asked.
      by: undefined,
      at: need.at,
      href: need.href,
      need,
    })),
    ...waiting().map((request) => ({
      id: request.id,
      title: withoutApp(says(request), request.project_name),
      app: request.project_name ?? undefined,
      by: request.token_name,
      at: request.created_at,
      until: request.expires_at,
      href: links.approval(request.id),
      request,
    })),
  ])
  const decision = useDecision()
  const people = usePeople()
  const settle = async (request: ApprovalRequest, approve: boolean) => {
    const stay = stayNear()
    await decision.settle(request, approve, says(request))
    stay()
  }
  const recent: [Column<ApprovalRequest>, ...Array<Column<ApprovalRequest>>] = [
    {
      title: 'Request',
      grow: 2,
      cell: (request) => (
        <Lines phone={{ under: [request.project_name, request.token_name] }}>
          {withoutApp(says(request), request.project_name)}
        </Lines>
      ),
    },
    {
      title: 'App',
      cut: true,
      cell: (request) => request.project_name ?? '–',
    },
    { title: 'Asked by', cut: true, cell: (request) => request.token_name },
    {
      title: 'Status',
      keep: true,
      cell: (request) => (
        <Badge is={approvalState(request)} text={statusLabel(request)} />
      ),
    },
    {
      title: 'Decided by',
      cut: true,
      cell: (request) =>
        request.decided_by_email ? people.named(request.decided_by_email) : '–',
    },
    {
      title: 'Decided',
      cell: (request) => <When at={request.decided_at ?? request.expires_at} />,
    },
  ]
  return (
    <Page title="Approvals">
      <Show
        when={all().length + own().length > 0}
        fallback={<Empty title="Nothing waits for approval" />}
      >
        <Section title="Waiting" count={rows().length}>
          <Show
            when={rows().length > 0}
            fallback={<Empty title="Nothing waits for approval" />}
          >
            <Table
              label="Waiting"
              columns={WAITING}
              items={rows()}
              id={(row) => row.id}
              href={(row) => row.href}
              acts={(row) => (
                <>
                  <Show when={row.need}>
                    {(need) => <OwnActs need={need()} />}
                  </Show>
                  <Show
                    when={row.request?.can_decide ? row.request : undefined}
                  >
                    {(request) => {
                      const pending = () => decision.deciding() === request().id
                      return (
                        <>
                          <Button
                            pending={pending()}
                            onClick={() => void settle(request(), false)}
                          >
                            Reject
                          </Button>
                          <Button
                            pending={pending()}
                            onClick={() => void settle(request(), true)}
                          >
                            Approve
                          </Button>
                        </>
                      )
                    }}
                  </Show>
                </>
              )}
            />
          </Show>
        </Section>
        <Show when={past().length > 0}>
          <Section title="Recent">
            <Table
              label="Recent"
              columns={recent}
              items={past()}
              id={(request) => request.id}
              href={(request) => links.approval(request.id)}
            />
          </Section>
        </Show>
      </Show>
    </Page>
  )
}
