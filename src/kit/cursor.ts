/** The arrow keys, Home and End along a drawing: from `at`, up to `last`. */
export function moved(
  event: KeyboardEvent,
  at: number | undefined,
  last: number,
): number | undefined {
  const now = at ?? last + 1
  const next = new Map([
    ['ArrowLeft', now - 1],
    ['ArrowRight', now + 1],
    ['Home', 0],
    ['End', last],
  ]).get(event.key)
  if (next === undefined) return at
  event.preventDefault()
  return Math.max(0, Math.min(last, next))
}
