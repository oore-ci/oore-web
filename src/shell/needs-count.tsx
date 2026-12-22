// How many things need someone, on the Home link. It asks the same
// questions Home does, so it loads after the first paint, on its own.
import { useNeeds } from '../data/use-needs'

export default function NeedsCount() {
  const needs = useNeeds()
  return <span class="count">{needs().length || ''}</span>
}
