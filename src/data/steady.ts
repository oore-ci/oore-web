// Keeping rows where a person last saw them.

/** The rows as they stood, each with the newest that is known of it. */
export function inPlace<T>(
  shown: ReadonlyArray<T>,
  known: ReadonlyArray<T>,
  id: (item: T) => string,
): Array<T> {
  const now = new Map(known.map((item) => [id(item), item]))
  return shown.map((item) => now.get(id(item)) ?? item)
}

/**
 * The new list in the order the old one had. What is new stands where the
 * sort puts it, and so does what has become `urgent` since; what got better
 * keeps its place, so an action does not send its own row away.
 */
export function keepPlaces<T>(
  shown: ReadonlyArray<T>,
  next: ReadonlyArray<T>,
  id: (item: T) => string,
  urgent: (item: T) => boolean,
): Array<T> {
  const before = new Map(shown.map((item, at) => [id(item), { item, at }]))
  const stays = (item: T) => {
    const was = before.get(id(item))
    return was && (urgent(was.item) || !urgent(item)) ? was.at : undefined
  }
  const list = next
    .filter((item) => stays(item) !== undefined)
    .toSorted((a, b) => (stays(a) ?? 0) - (stays(b) ?? 0))
  let above = 0
  for (const item of next) {
    const at = list.indexOf(item)
    if (at === -1) {
      list.splice(above, 0, item)
      above += 1
    } else above = Math.max(above, at + 1)
  }
  return list
}
