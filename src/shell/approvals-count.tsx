// How many calls from agents wait for a person, beside the Approvals link.
// It asks what Home's "Needs attention" asks, so the two share one answer.
import { listApprovalRequestsOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { answer } from '../data/answer'
import { optional } from '../data/cache'
import { client } from '../data/client'

export default function ApprovalsCount() {
  const agents = useQuery(() =>
    optional(
      listApprovalRequestsOptions({
        client: client(),
        query: { status: 'pending', limit: 20 },
      }),
    ),
  )
  // It never holds the bar back: the number shows once it is known.
  const waiting = () =>
    agents.isSuccess ? (answer(agents)?.approval_requests.length ?? 0) : 0
  return <span class="n">{waiting() || ''}</span>
}
