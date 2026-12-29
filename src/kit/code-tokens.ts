// What the parts of a command, a line of YAML or an address are, so that code
// is drawn as code. The tokens of a text always join up to that text.

export type Lang = 'sh' | 'yaml'

export interface Token {
  text: string
  /**
   * `name` is a program or a key, `flag` an option or a variable, `text` a
   * string or an address, `mark` what only holds the rest together.
   */
  is?: 'name' | 'flag' | 'text' | 'mark'
}

const SHELL =
  /\s+|"(?:[^"\\]|\\.)*"|'[^']*'|&&|\|\||[|;&<>]|[^\s"'|;&<>]+|["']/g
/** After these another program is named. */
const NEXT = new Set(['&&', '||', '|', ';', '&'])
/** They run what is named after them. */
const RUNS = new Set(['sudo', 'exec', 'env', 'time'])
const ADDRESS = /^(?:https?:\/\/|~?\/|\.{1,2}\/)/

function shell(text: string): Array<Token> {
  let named = false
  return (text.match(SHELL) ?? []).map((part, index): Token => {
    if (/^\s/.test(part)) {
      if (part.includes('\n')) named = false
      return { text: part }
    }
    if (index === 0 && part === '$') return { text: part, is: 'mark' }
    if (NEXT.has(part)) {
      named = false
      return { text: part, is: 'mark' }
    }
    if (part === '<' || part === '>') return { text: part, is: 'mark' }
    if (/^["']/.test(part)) return { text: part, is: 'text' }
    if (!named) {
      if (/^\w+=/.test(part)) return { text: part, is: 'flag' }
      named = !RUNS.has(part)
      return { text: part, is: 'name' }
    }
    if (/^(?:-|\$)/.test(part)) return { text: part, is: 'flag' }
    return ADDRESS.test(part) ? { text: part, is: 'text' } : { text: part }
  })
}

const YAML = /^(\s*(?:- +)?)([\w.-]+)(:)(\s.*)?$/

function yaml(text: string): Array<Token> {
  return text.split('\n').flatMap((line, index) => {
    const start: Array<Token> = index > 0 ? [{ text: '\n' }] : []
    const [, before, key, colon, value] = YAML.exec(line) ?? []
    if (!key) return [...start, { text: line }]
    return [
      ...start,
      { text: before },
      { text: key, is: 'name' as const },
      { text: colon, is: 'mark' as const },
      { text: value ?? '', is: 'text' as const },
    ]
  })
}

function address(text: string): Array<Token> {
  const [, scheme, rest] = /^(https?:\/\/)(\S+)$/.exec(text) ?? []
  return scheme ? [{ text: scheme, is: 'mark' }, { text: rest }] : [{ text }]
}

export function tokensOf(text: string, lang?: Lang): Array<Token> {
  const tokens =
    lang === 'sh' ? shell(text) : lang === 'yaml' ? yaml(text) : address(text)
  return tokens.filter((token) => token.text !== '')
}
