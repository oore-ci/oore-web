import { Query, type QueryCache } from '@tanstack/solid-query'

const asked = Object.getOwnPropertyDescriptor(Query.prototype, 'promise')

/**
 * Asking again never holds the screen. Solid Query hands the promise of a
 * refetch to Solid, and Solid then holds every change on the page, a click
 * included, until the slowest answer lands. A query that has an answer
 * keeps showing it instead, and the new one replaces it when it comes.
 */
export function neverHold(queries: QueryCache): void {
  queries.subscribe(({ type, query }) => {
    if (type !== 'added') return
    Object.defineProperty(query, 'promise', {
      configurable: true,
      get: () =>
        query.state.data === undefined ? asked?.get?.call(query) : undefined,
    })
  })
}
