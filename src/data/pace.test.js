import { expect, test } from 'bun:test'
import { median, pace, typicalRun, usualSteps } from './pace'

const NOW = 1_800_000_000
const build = (over) => ({
  id: 'b',
  pipeline_id: 'p',
  status: 'succeeded',
  started_at: NOW - 1000,
  finished_at: NOW - 700,
  ...over,
})
const running = build({
  status: 'running',
  started_at: NOW - 100,
  finished_at: undefined,
})

test('the middle one of an unordered list', () => {
  expect(median([9, 1, 5])).toBe(5)
  expect(median([])).toBeUndefined()
})

test('a usual run is that of builds alike that passed', () => {
  expect(
    typicalRun(running, [
      build({ finished_at: NOW - 600 }),
      build({}),
      build({ status: 'failed', finished_at: NOW - 999 }),
      build({ pipeline_id: 'other', finished_at: NOW }),
      build({ workflow: 'nightly', finished_at: NOW }),
      build({ rehearsal: true, finished_at: NOW }),
    ]),
  ).toBe(400)
  expect(typicalRun(running, [])).toBeUndefined()
})

test('a build says how long it has left, never that it is done', () => {
  expect(pace(running, 400, NOW)).toEqual({
    text: 'about 5m left',
    short: '5m left',
  })
  expect(pace(running, 100.1, NOW)?.short).toBe('5s left')
  expect(pace(running, 60, NOW)).toEqual({
    text: 'over its usual 1m',
    short: 'over its usual 1m',
  })
  expect(pace(running, undefined, NOW)).toBeUndefined()
  expect(pace(build({}), 400, NOW)).toBeUndefined()
})

test('the usual steps come in order with their middle length', () => {
  const steps = (...lengths) =>
    lengths.map((duration_ms, index) => ({ name: `s${index}`, duration_ms }))
  expect(
    usualSteps(running, [
      build({ step_results: steps(10, 200) }),
      build({ step_results: steps(30, 100) }),
      build({ step_results: steps(20, 300) }),
    ]),
  ).toEqual([
    { name: 's0', duration: 20 },
    { name: 's1', duration: 200 },
  ])
})
