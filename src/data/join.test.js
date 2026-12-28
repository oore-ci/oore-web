import { expect, test } from 'bun:test'
import { installCommand, joinCommand } from './join'

test('a runner installs the channel its Oore is on', () => {
  expect(installCommand('stable')).toBe(
    'curl -fsSL https://oore.build/install | bash',
  )
  expect(installCommand('alpha')).toBe(
    'curl -fsSL https://oore.build/install | OORE_CHANNEL=alpha bash',
  )
})

test('it joins at the address people use', () => {
  expect(joinCommand('https://ci.example.com/', 'oore_join_1')).toBe(
    '~/.oore/bin/oore runner join https://ci.example.com oore_join_1',
  )
})

test('localhost goes by its number, which the runner takes without https', () => {
  expect(joinCommand('http://localhost:4173', 'c')).toEndWith(
    'join http://127.0.0.1:4173 c',
  )
})
