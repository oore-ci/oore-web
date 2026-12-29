// What a person has seen and cleared in the bell. A need stands on Home until
// it is dealt with; its notice is news once, and comes back only when
// something new happened to it. Plain functions; `cleared.ts` keeps the marks.
import * as v from 'valibot'
import { newsOf, type Need } from './needs'

const marksSchema = v.record(v.string(), v.picklist(['seen', 'cleared']))
export type Marks = v.InferOutput<typeof marksSchema>

/** Anything unreadable is a bell nobody has opened yet. */
export function marksFrom(text: string | null): Marks {
  const found = v.safeParse(
    v.pipe(v.string(), v.parseJson(), marksSchema),
    text ?? '{}',
  )
  return found.success ? found.output : {}
}

/** What the bell lists. What did not load is no news, so it cannot be cleared. */
export const uncleared = (
  needs: ReadonlyArray<Need>,
  marks: Marks,
): Array<Need> =>
  needs.filter(
    (need) =>
      need.again || newsOf(need).some((news) => marks[news] !== 'cleared'),
  )

/** What the bell wears its dot for. */
export const unseen = (needs: ReadonlyArray<Need>, marks: Marks): Array<Need> =>
  needs.filter(
    (need) => !need.again && newsOf(need).some((news) => !(news in marks)),
  )

/** The marks after `needs` were seen or cleared. */
export function marked(
  marks: Marks,
  needs: ReadonlyArray<Need>,
  as: Marks[string],
): Marks {
  const next = { ...marks }
  for (const need of needs) {
    if (need.again) continue
    for (const news of newsOf(need)) {
      if (as === 'cleared' || !(news in next)) next[news] = as
    }
  }
  return next
}

/** Without what is over: the same trouble another day is news again. */
export function remaining(marks: Marks, needs: ReadonlyArray<Need>): Marks {
  const known = new Set(needs.flatMap(newsOf))
  const left = Object.entries(marks).filter(([news]) => known.has(news))
  return left.length === Object.keys(marks).length
    ? marks
    : Object.fromEntries(left)
}
