// Reading a source that is allowed to fail.
export interface Asked<Answer> {
  readonly isError: boolean
  readonly data: Answer | undefined
  /** 0 until it has answered once. */
  readonly dataUpdatedAt?: number
}

/**
 * What a source last said, or nothing when it never answered or was never
 * asked. One source failing must not hide what the others found. Nothing is
 * not none: `unanswered` tells a list that is empty from one that is unknown.
 */
export function answer<Answer>(source: Asked<Answer>, asked = true) {
  if (!asked || (source.isError && !source.dataUpdatedAt)) return undefined
  return source.data ?? undefined
}

/**
 * The answer when there is one to show now. It never holds the page, and a
 * later failure leaves what was read before.
 */
export function known<Answer>(source: Asked<Answer> & { isPending: boolean }) {
  return source.isPending ? undefined : answer(source)
}

/**
 * It was asked and never answered, so nobody knows. Like `answer` it holds
 * the page while the first answer is on its way; a part of a page that joins
 * later checks `isPending` first.
 */
export function unanswered(source: Asked<unknown>, asked = true): boolean {
  if (!asked) return false
  return source.isError ? !source.dataUpdatedAt : source.data === null
}

/**
 * Its first answer is on the way. `isLoading` would hold the page for good
 * behind a question that is not asked.
 */
export function coming(source: {
  fetchStatus: string
  isPending: boolean
}): boolean {
  return source.fetchStatus === 'fetching' && source.isPending
}
