import { expect, test } from 'bun:test'
import { joinCommand } from './join'

test('a runner installs the channel its Oore is on', () => {
  expect(joinCommand('https://ci.example.com/', 'oore_join_1', 'stable')).toBe(
    'curl -fsSL https://oore.build/install | bash && ~/.oore/bin/oore runner join https://ci.example.com oore_join_1',
  )
  expect(joinCommand('https://ci.example.com', 'c', 'alpha')).toContain(
    '| OORE_CHANNEL=alpha bash &&',
  )
})

test('localhost goes by its number, which the runner takes without https', () => {
  expect(joinCommand('http://localhost:4173', 'c', undefined)).toEndWith(
    'join http://127.0.0.1:4173 c',
  )
})
