import { expect, test } from 'bun:test'
import { readLog } from '../data/steps'
import { FINISHES_AFTER, finishingAt, finishingLog } from './finishing'

const NOW = 1_800_000_000

test('the build that ends does so at one second, its log with it', () => {
  const last = finishingAt(NOW, NOW + FINISHES_AFTER - 1)
  expect(last.status).toBe('running')
  const over = finishingAt(NOW, NOW + FINISHES_AFTER + 100)
  expect(over).toMatchObject({
    status: 'succeeded',
    finished_at: NOW + FINISHES_AFTER,
  })
  const states = (seconds) =>
    readLog(finishingLog(seconds), []).steps.map((step) => step.status)
  expect(states(FINISHES_AFTER - 1)).toEqual(['succeeded', 'running'])
  expect(states(FINISHES_AFTER)).toEqual(['succeeded', 'succeeded'])
})

test('its log only grows', () => {
  const [early, late] = [finishingLog(3), finishingLog(9)]
  expect(late.length).toBeGreaterThan(early.length)
  expect(late.slice(0, early.length)).toEqual(early)
})
