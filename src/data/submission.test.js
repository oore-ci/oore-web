import { expect, test } from 'bun:test'
import {
  firstTime,
  submissionFact,
  submissionLine,
  submitsAt,
  timeError,
} from './submission'
import { fromField, toField } from './time'

const now = new Date(2026, 11, 21, 16, 20).getTime() / 1000
const HOUR = 3600

test('a time field speaks the clock of its reader', () => {
  expect(toField(now)).toBe('2026-12-21T16:20')
  expect(fromField(toField(now))).toBe(now)
  expect(fromField('')).toBeUndefined()
})

test('a schedule starts at a full hour that is an hour away or more', () => {
  const first = firstTime(now)
  expect(first % HOUR).toBe(0)
  expect(first - now).toBeGreaterThanOrEqual(HOUR)
})

test('only a time to come, within a year, is taken', () => {
  expect(timeError('', now)).toBe('Pick a day and a time')
  expect(timeError(toField(now), now)).toContain('still to come')
  expect(timeError(toField(now + 400 * 24 * HOUR), now)).toContain('a year')
  expect(timeError(toField(now + HOUR), now)).toBeUndefined()
})

test('a release says when it goes to review, until it went', () => {
  const release = (status) => ({
    submission_schedule: { id: 's', submit_at: now, status },
  })
  expect(submissionLine(release('scheduled'))).toContain('16:20')
  expect(submitsAt(release('failed'))).toBeUndefined()
  expect(submissionLine(release('failed'))).toBeUndefined()
  expect(submissionLine({})).toBeUndefined()
})

test('a submission that did not go out says why', () => {
  const failed = { id: 's', submit_at: now, status: 'failed' }
  expect(
    submissionFact({ submission_schedule: { ...failed, error: 'No build' } }),
  ).toBe('Not submitted: No build')
  expect(submissionFact({ submission_schedule: failed })).toContain('Oore')
  expect(submissionFact({})).toBeUndefined()
})
