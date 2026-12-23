// A question per app. A browser opens six connections to a daemon; these take
// two of them, so a click never waits in line behind a long list of apps.
const LANES = 2

export async function inLanes<Item, Answer>(
  items: ReadonlyArray<Item>,
  ask: (item: Item) => Promise<Answer>,
): Promise<Array<Answer>> {
  const left = items.entries()
  const answers = new Array<Answer>(items.length)
  const lane = async () => {
    for (const [at, item] of left) answers[at] = await ask(item)
  }
  await Promise.all(Array.from({ length: LANES }, lane))
  return answers
}
