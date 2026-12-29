// How a list of kept pages is read back and added to.
import * as v from 'valibot'

const placeSchema = v.object({
  title: v.string(),
  /** An address inside Oore; anything else is not a place to keep. */
  href: v.pipe(v.string(), v.regex(/^\/(?!\/)/)),
  /** The app it belongs to, when its own name does not say. */
  of: v.optional(v.string()),
  /** That app's id, for its logo. Older pins do not have it. */
  app: v.optional(v.string()),
})

export type KeptPlace = v.InferOutput<typeof placeSchema>

const placesSchema = v.pipe(
  v.string(),
  v.parseJson(),
  v.array(v.unknown()),
  // One entry that cannot be read does not lose the others.
  v.transform((entries) =>
    entries.flatMap((entry) => {
      const found = v.safeParse(placeSchema, entry)
      return found.success ? [found.output] : []
    }),
  ),
)

export function placesFrom(text: string | null): Array<KeptPlace> {
  const found = v.safeParse(placesSchema, text)
  return found.success ? found.output : []
}

/** The list with the place at `href` moved to where the one at `to` is. */
export function movedTo(
  now: ReadonlyArray<KeptPlace>,
  href: string,
  to: string,
): Array<KeptPlace> {
  const from = now.findIndex((each) => each.href === href)
  const at = now.findIndex((each) => each.href === to)
  if (from < 0 || at < 0) return [...now]
  const rest = now.filter((each) => each.href !== href)
  return [...rest.slice(0, at), now[from], ...rest.slice(at)]
}

/** The newest first, each address once. */
export function withRecent(
  now: ReadonlyArray<KeptPlace>,
  place: KeptPlace,
  most: number,
): Array<KeptPlace> {
  return [place, ...now.filter((each) => each.href !== place.href)].slice(
    0,
    most,
  )
}
