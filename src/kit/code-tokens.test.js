import { expect, test } from 'bun:test'
import { tokensOf } from './code-tokens'

const marked = (text, lang) =>
  tokensOf(text, lang)
    .filter((token) => token.is)
    .map((token) => `${token.is} ${token.text}`)

test('a command names its programs, options and addresses', () => {
  expect(
    marked(
      'curl -fsSL https://oore.build/install | OORE_CHANNEL=alpha bash',
      'sh',
    ),
  ).toEqual([
    'name curl',
    'flag -fsSL',
    'text https://oore.build/install',
    'mark |',
    'flag OORE_CHANNEL=alpha',
    'name bash',
  ])
  expect(marked('$ sudo rm -rf "my dir" && ls', 'sh')).toEqual([
    'mark $',
    'name sudo',
    'name rm',
    'flag -rf',
    'text "my dir"',
    'mark &&',
    'name ls',
  ])
})

test('a line of YAML is a key and its value', () => {
  expect(marked('runs_on: macos', 'yaml')).toEqual([
    'name runs_on',
    'mark :',
    'text  macos',
  ])
})

test('only the start of an address is quiet, and a token is left alone', () => {
  expect(marked('https://ci.acme.dev/mcp')).toEqual(['mark https://'])
  expect(marked('oore_rt_4f1e')).toEqual([])
})

test('nothing is lost, whatever was typed', () => {
  for (const text of [
    `echo "never closed 'here`,
    'a <b> 2>&1 >out.txt; c',
    '',
    '- name: "x"\n\n  run: |\n    a: b\n',
    'https://',
  ]) {
    for (const lang of ['sh', 'yaml', undefined]) {
      expect(
        tokensOf(text, lang)
          .map((token) => token.text)
          .join(''),
      ).toBe(text)
    }
  }
})
