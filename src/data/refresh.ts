// After something changes on the daemon, the answers that depend on it are
// asked for again. Tags are the ones the generated query keys carry.
import { useMutation } from '@tanstack/solid-query'
import { cache } from './cache'
import { queryAsks, queryHasTag } from './live-events'

export function refresh(...tags: Array<string>): Promise<void> {
  const stale = new Set(tags)
  return cache.invalidateQueries({
    predicate: (query) => queryHasTag(query, stale),
  })
}

/**
 * Asks again only the named operations, such as `listProjects`. A tag can
 * cover far more than changed: every app's own answers carry `Projects`.
 */
export function refreshAsked(...operations: Array<string>): Promise<void> {
  const stale = new Set(operations)
  return cache.invalidateQueries({
    predicate: (query) => queryAsks(query, stale),
  })
}

export function mutateAction<Sent, Made>(
  send: (sent: Sent) => Promise<Made>,
  ...stale: Array<string>
) {
  return useMutation(() => ({
    mutationFn: send,
    onSuccess: () => refresh(...stale),
  }))
}

/**
 * For taking a thing away. What depends on it is asked for again after the
 * page that shows it has had a chance to leave, and nobody waits for that.
 */
export function mutateRemoval<Sent, Made>(
  send: (sent: Sent) => Promise<Made>,
  ...stale: Array<string>
) {
  return useMutation(() => ({
    mutationFn: send,
    onSuccess: () => {
      setTimeout(() => void refresh(...stale))
    },
  }))
}

export function mutateActionSettled<Sent, Made>(
  send: (sent: Sent) => Promise<Made>,
  ...stale: Array<string>
) {
  return useMutation(() => ({
    mutationFn: send,
    onSettled: () => refresh(...stale),
  }))
}

export function mutateActionAsked<Sent, Made>(
  send: (sent: Sent) => Promise<Made>,
  ...operations: Array<string>
) {
  return useMutation(() => ({
    mutationFn: send,
    onSuccess: () => refreshAsked(...operations),
  }))
}
