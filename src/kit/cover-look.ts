// Which colours and which drawing an app's cover has. Both come from the
// app's id, so an app looks the same to everyone who never chose another.
import { createSignal } from 'solid-js'

export const HUES = [
  'cobalt',
  'magenta',
  'teal',
  'cocoa',
  'violet',
  'olive',
  'sky',
  'slate',
] as const

export type Hue = (typeof HUES)[number]

/** The drawings a cover can have, all made of rings and discs. */
export const ARTS = 6

export interface CoverLook {
  hue: Hue
  /** 0 to `ARTS` - 1. */
  art: number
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

export function coverFor(id: string): CoverLook {
  const seed = hash(id)
  return {
    hue: HUES[seed % HUES.length] ?? 'cobalt',
    art: Math.floor(seed / HUES.length) % ARTS,
  }
}

const [chosen, setChosen] = createSignal<ReadonlyMap<string, CoverLook>>(
  new Map(),
)

export { setChosen as setCovers }

/** The cover this browser chose for the app, or the one its id gives. */
export const coverLook = (id: string): CoverLook =>
  chosen().get(id) ?? coverFor(id)
