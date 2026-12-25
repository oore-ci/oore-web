// What a Face and a Cover draw for a name.
const TOOL = /(?:^|[\s_-])(?:bot|agent|ci|automation|service)$/i

/**
 * Whole characters: an emoji is more than one unit of a string. Firefox has
 * no Segmenter before 125, where a joined emoji comes apart.
 */
const whole = 'Segmenter' in Intl ? new Intl.Segmenter() : undefined
const charactersOf = (word: string): Array<string> =>
  whole
    ? Array.from(whole.segment(word), (each) => each.segment)
    : Array.from(word)
const firstOf = (word = '', most = 1) =>
  charactersOf(word).slice(0, most).join('')

/** "Mina Patel" is MP, "jordan-kim" is JK, "sam@acme.dev" is S. */
export function initials(name: string): string {
  const [words = ''] = name.trim().split('@')
  const parts = words.split(/[\s._-]+/).filter(Boolean)
  const first = firstOf(parts[0]) || '?'
  const last = parts.length > 1 ? firstOf(parts.at(-1)) : ''
  return `${first}${last}`.toUpperCase()
}

/**
 * What an app's icon says: "FL" for FlutterShop, "TB" for Tideway Business,
 * which stands apart from Tideway Pay.
 */
export function letters(name: string): string {
  const [first = '', second] = name
    .trim()
    .split(/[\s._-]+/)
    .filter(Boolean)
  return (
    second ? `${firstOf(first)}${firstOf(second)}` : firstOf(first, 2)
  ).toUpperCase()
}

export const isTool = (name: string): boolean => TOOL.test(name.trim())
