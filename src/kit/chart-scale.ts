// Where the scale of a Chart ends, and how many lines it takes to get there.
/** Steps a person counts in, ten times as large as often as needed. */
const STEPS = [1, 2, 5, 10, 15, 20, 25]

/** Three or four lines, whichever ends nearer above what was most. */
export function scale(most: number): { top: number; lines: number } {
  for (let ten = 1; ; ten *= 10) {
    const fits = STEPS.flatMap((step) =>
      [3, 4].map((lines) => ({ top: step * ten * lines, lines })),
    ).filter(({ top }) => top >= most)
    const [first, ...rest] = fits
    if (first) {
      return rest.reduce(
        (best, one) => (one.top < best.top ? one : best),
        first,
      )
    }
  }
}

/** The next round number a scale can end on. */
export const scaleTop = (most: number): number => scale(most).top
