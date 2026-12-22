// The covers a person gave their apps, kept in this browser. An app without
// one wears the cover its id gives.
import * as v from 'valibot'
import {
  ARTS,
  coverLook,
  HUES,
  setCovers,
  type CoverLook,
} from '../kit/cover-look'

const KEY = 'oore_covers'

const coversSchema = v.pipe(
  v.string(),
  v.parseJson(),
  v.record(
    v.string(),
    v.object({
      hue: v.picklist(HUES),
      art: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(ARTS - 1)),
    }),
  ),
)

export function coversFrom(text: string | null): Map<string, CoverLook> {
  const found = v.safeParse(coversSchema, text)
  return new Map(found.success ? Object.entries(found.output) : [])
}

export function readCovers(): void {
  try {
    setCovers(coversFrom(localStorage.getItem(KEY)))
  } catch {
    // Storage is blocked: every app wears its own.
  }
}

export function setCover(id: string, change: Partial<CoverLook>): void {
  setCovers((now) => {
    const next = new Map(now).set(id, { ...coverLook(id), ...change })
    try {
      localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(next)))
    } catch {
      // Storage is blocked: the cover lasts until the page closes.
    }
    return next
  })
}

export const HUE_CHOICES = HUES.map((hue) => ({
  id: hue,
  title: `${hue[0].toUpperCase()}${hue.slice(1)}`,
}))

export const hueFrom = (id: string) => HUES.find((hue) => hue === id)

const ART_NAMES = ['Waves', 'Moons', 'Grid', 'Halves', 'Orbit', 'Corners']

export const ART_CHOICES = ART_NAMES.map((title, art) => ({
  id: String(art),
  title,
}))
