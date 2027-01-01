// What the picture files of the tour are called.
import { VIEWS } from './views.ts'

export type Theme = 'light' | 'dark'
export type When = 'before' | 'after'
export const THEMES: Array<Theme> = ['dark', 'light']

// Pictures are kept by name: of two the same, one would hide the other.
const seen = new Set<string>()
for (const { name } of VIEWS) {
  if (seen.has(name)) throw new Error(`Two views are called ${name}`)
  seen.add(name)
}

/** "Builds, filter", the ninth of the tour, is "09-builds-filter" as a file. */
export const fileName = (name: string) => {
  const at = VIEWS.findIndex((view) => view.name === name) + 1
  const words = name
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, '-')
    .replaceAll(/^-|-$/g, '')
  return `${String(at).padStart(2, '0')}-${words}`
}

/** The file in `single` that holds this picture. */
export const pictureName = (name: string, theme: Theme, when: When) =>
  `${fileName(name)}-${theme}-${when}.png`
