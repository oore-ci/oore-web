// Reads a list the daemon gives a page at a time to its end.
import { inLanes } from './lanes'

interface Page<Item> {
  items: ReadonlyArray<Item>
  /** How many there are in all. */
  total: number
}

export async function everyPage<Item extends { id: string }>(
  ask: (offset: number) => Promise<Page<Item>>,
  /** How far to read a list that may be very long. */
  most = Infinity,
) {
  const first = await ask(0)
  const step = first.items.length
  const rest = step
    ? Array.from(
        {
          length: Math.ceil(Math.min(first.total, most) / step) - 1,
        },
        (_, at) => (at + 1) * step,
      )
    : []
  const pages = [first, ...(await inLanes(rest, ask))]
  // What moved up between two pages may be in both.
  const items = [
    ...new Map(
      pages.flatMap((page) => page.items).map((item) => [item.id, item]),
    ).values(),
  ]
  return { items, total: Math.max(items.length, first.total) }
}
