import { expect, test } from 'bun:test'
import { buildLine, timeLeft } from './board'

const NOW = 1_800_000_000
const build = (over) => ({
  id: 'b',
  build_number: 7,
  status: 'succeeded',
  commit_title: 'Add Hindi',
  queued_at: NOW - 900,
  started_at: NOW - 600,
  finished_at: NOW - 300,
  context: { pipeline_name: 'iOS, nightly' },
  ...over,
})

test('a build in a list says its pipeline and how it went', () => {
  expect(buildLine(build({}), [], NOW)).toMatchObject({
    text: '#7 iOS, nightly, passed in 5m',
    how: 'passed in 5m',
  })
  expect(buildLine(build({ status: 'canceled' }), [], NOW).how).toBe('canceled')
  expect(
    buildLine(build({ status: 'queued', started_at: null }), [], NOW).how,
  ).toBe('queued for 15m')
})

test('the time left is what such a build usually takes', () => {
  expect(timeLeft(NOW - 120, 600, NOW)).toMatchObject({
    share: 0.2,
    big: '8m left',
  })
  expect(timeLeft(NOW - 120, undefined, NOW).share).toBeUndefined()
  expect(timeLeft(NOW - 660, 600, NOW)).toMatchObject({
    share: 1,
    big: '1m over',
  })
})
