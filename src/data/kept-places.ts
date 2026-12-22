// How a list of kept pages is read back and added to.
import * as v from 'valibot'

const placeSchema = v.object({
  title: v.string(),
  /** An address inside Oore; anything else is not a place to keep. */
  href: v.pipe(v.string(), v.regex(/^\/(?!\/)/)),
  /** The app it belongs to, when its own name does not say. */
  of: v.optional(v.string()),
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
