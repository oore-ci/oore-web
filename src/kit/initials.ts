// What a Face draws for a name.
const TOOL = /(?:^|[\s_-])(?:bot|agent|ci|automation|service)$/i
/** Round the colour wheel in steps far enough apart to tell two people. */
const HUE_STEP = 47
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

/** A hue in degrees; the same name always has the same one. */
export function toneOf(name: string): number {
  const said = initials(name) + name.trim().toLowerCase().replaceAll(/\W+/g, '')
  let sum = 0
  for (let index = 0; index < said.length; index += 1) {
    sum = (sum * 31 + said.charCodeAt(index)) % 9973
  }
  return (sum * HUE_STEP) % WHEEL
}
