// How many things need someone, on the Inbox link. It asks the same
// questions the inbox does, so it loads after the first paint, on its own.
import { useNeeds } from '../data/use-needs'

export default function NeedsCount() {
  const needs = useNeeds()
  return <span class="n">{needs().length || ''}</span>
}
