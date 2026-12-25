// A large answer read as one thing.
import { answer, type Asked } from './answer'

/**
 * What a source last said, for a memo that goes through all of it. Each field
 * of an answer is watched by whoever reads it, which for 300 apps is many
 * thousands. This watches when the source last answered; go through what it
 * returns inside `untrack`.
 */
export function asOne<Answer>(source: Required<Asked<Answer>>, asked = true) {
  return asked && source.dataUpdatedAt >= 0 ? answer(source) : undefined
}
