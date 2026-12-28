// How many builds, releases and calls from agents wait for a person, beside
// the Approvals link. It asks what the bell asks, so the two share one answer.
import { answer } from '../data/answer'
import { BESIDE } from '../data/as-of'
import { approvalNeeds } from '../data/needs'
import { useInbox, useWaiting } from '../data/use-needs'

export default function ApprovalsCount() {
  const agents = useWaiting(BESIDE)
  // It never holds the bar back: the number shows once it is known.
  const inbox = useInbox(BESIDE)
  const waiting = () =>
    (agents.isSuccess ? (answer(agents)?.total ?? 0) : 0) +
    (inbox.isSuccess ? approvalNeeds(answer(inbox)?.items ?? []).length : 0)
  return <span class="n">{waiting() || ''}</span>
}
