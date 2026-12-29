// What reaches the signed-in person.
import type { PersonalBuildEvents } from '@oore/client/models'

export const BUILD_EVENTS: Array<{ id: PersonalBuildEvents; title: string }> = [
  { id: 'off', title: 'None' },
  { id: 'failed', title: 'Failed' },
  { id: 'all', title: 'All' },
]

export function buildEvents(id: string): PersonalBuildEvents | undefined {
  return BUILD_EVENTS.find((choice) => choice.id === id)?.id
}
