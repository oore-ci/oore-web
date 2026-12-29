import { expect, test } from 'bun:test'
import { starter } from './build-cells'

const named = (who) => (who === 'mina@acme.dev' ? 'Mina Patel' : who)

test('a build names who started it, or else what did', () => {
  const push = { trigger_type: 'webhook', trigger_event: 'push' }
  expect(starter({ ...push, trigger_actor: 'mina@acme.dev' }, named)).toBe(
    'Mina Patel',
  )
  expect(starter(push, named)).toBe('Push')
  expect(starter({ trigger_type: 'api' }, named)).toBe('API')
})
