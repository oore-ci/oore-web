// When what is on screen was last true. An answer whose refresh failed stays
// on screen, and the page then says how old it is.
import type { Query } from '@tanstack/solid-query'

/** Marks a question the frame asks on every page. */
export type Beside = { beside?: boolean }

/** The parts of a query this looks at. */
export interface Asked {
  state: Pick<Query['state'], 'status' | 'data' | 'dataUpdatedAt'>
  observers: ReadonlyArray<{ options: { meta?: Beside } }>
}

/** What the sidebar asks says nothing about the page beside it. */
export const BESIDE: Beside = { beside: true }

/**
 * The time of the oldest answer on the page that could not be refreshed, in
 * seconds. While the daemon is away, all of it is as old as the last answer
 * that came. Nothing while everything on the page is fresh.
 */
export function asOfSeconds(
  asked: ReadonlyArray<Asked>,
  away: boolean,
): number | undefined {
  const stale = asked.filter(
    ({ state, observers }) =>
      state.status === 'error' &&
      state.data !== undefined &&
      observers.some(({ options }) => !options.meta?.beside),
  )
  const times = (from: ReadonlyArray<Asked>) =>
    from.map(({ state }) => state.dataUpdatedAt).filter((at) => at > 0)
  const [oldest] = times(stale).toSorted((a, b) => a - b)
  const [last] = away ? times(asked).toSorted((a, b) => b - a) : []
  const at = oldest ?? last
  return at === undefined ? undefined : Math.floor(at / 1000)
}
