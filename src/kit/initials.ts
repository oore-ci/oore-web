// What a Face draws for a name.
const TOOL = /(?:^|[\s_-])(?:bot|agent|ci|automation|service)$/i
/** Round the colour wheel in steps far enough apart to tell two people. */
const TONES = 12
const WHEEL = 360

/** "Mina Patel" is MP, "jordan-kim" is JK, "sam@acme.dev" is S. */
export function initials(name: string): string {
  const [words = ''] = name.trim().split('@')
  const parts = words.split(/[\s._-]+/).filter(Boolean)
  const first = parts[0]?.[0] ?? '?'
  const last = parts.length > 1 ? (parts.at(-1)?.[0] ?? '') : ''
  return `${first}${last}`.toUpperCase()
}

export const isTool = (name: string): boolean => TOOL.test(name.trim())

const OFFSET = 0x811c9dc5
const PRIME = 0x01000193

/** A hue in degrees; the same name always has the same one. */
export function toneOf(name: string): number {
  let value = OFFSET
  for (const letter of name.trim().toLowerCase().replaceAll(/\W+/g, '')) {
    value = Math.imul(value ^ (letter.codePointAt(0) ?? 0), PRIME)
  }
  return (((value ^ (value >>> 15)) >>> 0) % TONES) * (WHEEL / TONES)
}
