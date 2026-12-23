// How many calls from agents wait for a person, beside the Approvals link.
// It asks what Home's "Needs attention" asks, so the two share one answer.
import { answer } from '../data/answer'
import { useWaiting } from '../data/use-needs'

export default function ApprovalsCount() {
  const agents = useWaiting()
  // It never holds the bar back: the number shows once it is known.
  const waiting = () => (agents.isSuccess ? (answer(agents)?.total ?? 0) : 0)
  return <span class="n">{waiting() || ''}</span>
}
