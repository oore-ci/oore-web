// Which rows a Table shows, in what order and how many, and how the address
// says so. It has no part of the kit in it, so it is tested on its own.
export interface Order {
  /** The heading the rows are sorted by. */
  by: string
  down: boolean
}

/** The rows a table draws at first, and those each "Show more" adds. */
export const PAGE = 50
/** With no more than these, looking is quicker than searching. */
export const FEW = 12

/** "Last build" is `last-build` in the address, or `-last-build` downwards. */
const slug = (title: string) => title.toLowerCase().replaceAll(' ', '-')

export const orderWord = (order: Order | undefined) =>
  order && `${order.down ? '-' : ''}${slug(order.by)}`

export function orderFrom(
  word: string | undefined,
  titles: ReadonlyArray<string>,
): Order | undefined {
  const down = word?.startsWith('-') ?? false
  const by = titles.find((title) => slug(title) === word?.slice(down ? 1 : 0))
  return by === undefined ? undefined : { by, down }
}

/** A heading sorts up, then down, then gives the rows their own order back. */
export function turned(
  now: Order | undefined,
  title: string,
): Order | undefined {
  if (now?.by !== title) return { by: title, down: false }
  return now.down ? undefined : { by: title, down: true }
}

/** How many pages an address asks for. */
export function pagesFrom(word: string | undefined): number {
  const pages = Number(word)
  return Number.isInteger(pages) && pages > 1 ? pages : 1
}

/**
 * How long a column lasts while the table gets narrower, from 0. The name and
 * what stays on a phone go last, what is spare goes first.
 */
export function ranks(
  columns: ReadonlyArray<{ keep?: boolean; spare?: boolean }>,
): Array<number> {
  const worth = columns.map((column, index) =>
    index === 0 || column.keep ? 0 : column.spare ? 2 : 1,
  )
  const best = worth
    .map((_, index) => index)
    .toSorted((a, b) => (worth[a] ?? 0) - (worth[b] ?? 0) || a - b)
  return worth.map((_, index) => best.indexOf(index))
}
