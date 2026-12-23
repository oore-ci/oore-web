// Which colour and which picture an app's icon has. The picture comes from
// the app's name and the colour from its id, so an app looks the same to
// everyone who never chose another.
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

/** Each picture with the words in a name that ask for it. */
const ART_WORDS = {
  letter: undefined,
  bag: /shop|store|cart|market|buy|retail/i,
  card: /pay|bank|wallet|card|money|coin|invoice|finance/i,
  grid: /admin|dashboard|console|internal|portal|manage/i,
  code: /dev|tool|sample|example|test|kit|debug/i,
  pin: /field|map|place|visit|locat|sales/i,
  truck: /fleet|deliver|driver|truck|track|courier|logist/i,
  chat: /chat|message|support|talk|help/i,
  heart: /health|care|fit|well|medic/i,
  music: /music|audio|radio|play|podcast/i,
  book: /learn|book|read|course|school|docs/i,
  bars: /stat|analytic|report|trade|stock|market/i,
  bolt: /energy|power|charge|quick|fast/i,
} as const

export type Art = keyof typeof ART_WORDS

// SAFETY: the keys of a constant object are exactly the names in its type.
const arts = Object.keys(ART_WORDS) as Array<Art>
export { arts as ARTS }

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

export function coverFor(id: string, name: string): CoverLook {
  return {
    hue: HUES[hash(id) % HUES.length] ?? 'blue',
    art: arts.find((art) => ART_WORDS[art]?.test(name)) ?? 'letter',
  }
}

const [chosen, setChosen] = createSignal<ReadonlyMap<string, CoverLook>>(
  new Map(),
)

export { setChosen as setCovers }

/** The icon this browser chose for the app, or the one it has by itself. */
export const coverLook = (app: { id: string; name: string }): CoverLook =>
  chosen().get(app.id) ?? coverFor(app.id, app.name)
