import { expect, test } from 'bun:test'
import { calledOff } from './called-off'

const named = (email) => (email === 'sam@x.dev' ? 'Sam Lee' : email)
const canceled = { status: 'canceled', started_at: 100, finished_at: 220 }
const event = (over) => ({ to_status: 'canceled', ...over })
const says = (build, ...events) => calledOff(build, events, named)

test('who stopped a build is named, with how far it had got', () => {
  const byHand = event({ actor: 'sam@x.dev', reason: 'canceled by user' })
  expect(says(canceled, byHand)).toBe('By Sam Lee, after 2m')
  expect(says(canceled, event({ actor: 'usr-1' }))).toBe('After 2m')
  expect(says({ status: 'canceled' })).toBeUndefined()
})

test('a refusal, a newer push and the daemon each say so', () => {
  const approval = {
    state: 'rejected',
    decided_by: 'sam@x.dev',
    reason: 'Wrong tag',
  }
  expect(says({ ...canceled, approval })).toBe('Sam Lee: Wrong tag')
  expect(says({ ...canceled, superseded_by: { build_number: 9 } })).toBe(
    'A newer push took its place',
  )
  const late = event({ reason: 'approval request expired after 3 days' })
  expect(says(canceled, late)).toBe('Approval request expired after 3 days')
  expect(says({ status: 'expired' })).toBe('Its files were cleaned up')
  expect(says({ status: 'failed' })).toBeUndefined()
})
