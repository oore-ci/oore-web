// A large answer read as one thing.
import { answer } from './answer'

interface Asked<Answer> {
  readonly isError: boolean
  readonly data: Answer | undefined
  readonly dataUpdatedAt: number
}

/**
 * What a source last said, for a memo that goes through all of it. Each field
 * of an answer is watched by whoever reads it, which for 300 apps is many
 * thousands. This watches when the source last answered; go through what it
 * returns inside `untrack`.
 */
export function asOne<Answer>(source: Asked<Answer>, asked = true) {
  return asked && source.dataUpdatedAt >= 0 ? answer(source) : undefined
}
