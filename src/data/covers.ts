// The icons a person gave their apps, kept in this browser. An app without
// one wears the icon its name and id give.
import * as v from 'valibot'
import type { App } from '../kit/cover'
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
      art: v.picklist(ARTS),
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

export function setCover(app: App, change: Partial<CoverLook>): void {
  setCovers((now) => {
    const next = new Map(now).set(app.id, { ...coverLook(app), ...change })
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

export const ART_CHOICES = ARTS.map((art) => ({
  id: art,
  title: `${art[0].toUpperCase()}${art.slice(1)}`,
}))

export const artFrom = (id: string) => ARTS.find((art) => art === id)
