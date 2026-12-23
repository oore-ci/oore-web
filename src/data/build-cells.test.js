import { expect, test } from 'bun:test'
import { startedLine } from './build-cells'

const named = (who) => (who === 'mina@acme.dev' ? 'Mina Patel' : who)
const build = (over) => ({
  trigger_type: 'webhook',
  trigger_event: 'push',
  trigger_actor: 'mina@acme.dev',
  commit_author: 'Mina Patel',
  ...over,
})

test('whoever pushed their own commit is named once', () => {
  expect(startedLine(build(), named)).toBe('Push')
  expect(startedLine(build({ trigger_actor: 'octocat' }), named)).toBe(
    'Push · octocat',
  )
})

test('whoever started it by hand is always named', () => {
  expect(startedLine(build({ trigger_event: 'manual' }), named)).toBe(
    'Manual · Mina Patel',
  )
})
