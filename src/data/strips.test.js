import { expect, test } from 'bun:test'
import {
  byPipeline,
  dayLine,
  dayMarks,
  dayStart,
  periodMarks,
  runMarks,
  runsLine,
  SLOT,
  SLOTS,
} from './strips'

const NOW = 1_800_000_000
const build = (over) => ({
  id: 'b',
  build_number: 1,
  pipeline_id: 'p',
  status: 'succeeded',
  created_at: NOW - 60,
  started_at: NOW - 400,
  finished_at: NOW - 300,
  ...over,
})

test('runs are drawn oldest first and each says and links its build', () => {
  const marks = runMarks(
    [
      build({
        id: 'c',
        build_number: 3,
        status: 'running',
        started_at: NOW - 50,
        finished_at: undefined,
      }),
      build({
        id: 'b',
        build_number: 2,
        status: 'failed',
        started_at: NOW - 500,
      }),
      build({ id: 'a', status: 'canceled' }),
    ],
    NOW,
  )
  expect(marks.map((mark) => [mark.is, mark.size, mark.href])).toEqual([
    ['skip', 0.25, '/builds/a'],
    ['bad', 1, '/builds/b'],
    ['run', 0.25, '/builds/c'],
  ])
  expect(marks[1].title).toBe('#2 failed after 3m 20s · 5m ago')
})

test('the strip in a sentence', () => {
  expect(runsLine([build({})])).toBe('Last build')
  expect(runsLine([build({}), build({ status: 'timed_out' })])).toBe(
    'Last 2 builds, 1 failed',
  )
  expect(runsLine([build({}), build({}), build({})], 2)).toBe('Last 2 builds')
})

test('builds are split by pipeline in the order they came', () => {
  const split = byPipeline([
    build({ id: '1' }),
    build({ id: '2', pipeline_id: 'q' }),
    build({ id: '3' }),
  ])
  expect(split.get('p')?.map((each) => each.id)).toEqual(['1', '3'])
})

test('a day is 48 half hours; a busy one links to its builds', () => {
  const now = { created_at: NOW }
  const marks = dayMarks([build(now), build({ ...now, status: 'failed' })], NOW)
  expect(marks).toHaveLength(SLOTS)
  const last = marks.at(-1)
  const from = dayStart(NOW) + (SLOTS - 1) * SLOT
  expect(last).toMatchObject({
    is: 'ok',
    size: 1,
    bad: 0.5,
    href: `/builds?from=${from}&to=${from + SLOT}`,
  })
  expect(last?.title).toEndWith('2 builds, 1 failed')
  expect(marks[0].is).toBe('none')
  expect(marks[0].href).toBeUndefined()
  expect(dayLine([build({ status: 'failed' })], NOW)).toBe(
    '1 build in the last 24 hours, 1 failed',
  )
  expect(dayLine([], NOW)).toBe('No builds in the last 24 hours')
})

test('a period is a mark a day', () => {
  const day = (over) => ({
    day_start: NOW,
    succeeded: 0,
    failed: 0,
    other: 0,
    ...over,
  })
  const [quiet, busy] = periodMarks([day({}), day({ succeeded: 3, failed: 1 })])
  expect(quiet.is).toBe('none')
  expect(busy).toMatchObject({
    size: 1,
    bad: 0.25,
    href: `/builds?from=${NOW}&to=${NOW + 86_400}`,
  })
  expect(busy.title).toEndWith('4 builds, 1 failed')
})
