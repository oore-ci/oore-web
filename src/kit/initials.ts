// What a Face draws for a name.
const TOOL = /(?:^|[\s_-])(?:bot|agent|ci|automation|service)$/i

/** "Mina Patel" is MP, "jordan-kim" is JK, "sam@acme.dev" is S. */
export function initials(name: string): string {
  const [words = ''] = name.trim().split('@')
  const parts = words.split(/[\s._-]+/).filter(Boolean)
  const first = parts[0]?.[0] ?? '?'
  const last = parts.length > 1 ? (parts.at(-1)?.[0] ?? '') : ''
  return `${first}${last}`.toUpperCase()
}

export const isTool = (name: string): boolean => TOOL.test(name.trim())
