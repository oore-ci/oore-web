// Which colour an app has, and whether it wears its letters or a picture. The
// colour comes from its id, so an app looks the same to everyone who never
// chose another.
import { createSignal } from 'solid-js'

export const HUES = [
  'blue',
  'violet',
  'orange',
  'teal',
  'pink',
  'graphite',
  'green',
  'red',
] as const

export type Hue = (typeof HUES)[number]

/** What an app can wear instead of its letters. */
export const ARTS = [
  'letter',
  'bag',
  'card',
  'grid',
  'code',
  'pin',
  'truck',
  'chat',
  'heart',
  'music',
  'book',
  'bars',
  'bolt',
] as const

export type Art = (typeof ARTS)[number]

export interface CoverLook {
  hue: Hue
  art: Art
}

const OFFSET = 7966
const PRIME = 0x01000193

/** FNV-1a: ids that differ in one digit land far apart. */
function hash(text: string): number {
  let value = OFFSET
  for (let index = 0; index < text.length; index += 1) {
    value = Math.imul(value ^ text.charCodeAt(index), PRIME)
  }
  return (value ^ (value >>> 15)) >>> 0
}

export const coverFor = (id: string): CoverLook => ({
  hue: HUES[hash(id) % HUES.length] ?? 'blue',
  art: 'letter',
})

const [chosen, setChosen] = createSignal<ReadonlyMap<string, CoverLook>>(
  new Map(),
)

export { setChosen as setCovers }

/** The icon this browser chose for the app, or the one it has by itself. */
export const coverLook = (app: { id: string }): CoverLook =>
  chosen().get(app.id) ?? coverFor(app.id)
