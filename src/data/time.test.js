import { expect, test } from 'bun:test'
import {
  ago,
  clockTime,
  dateName,
  dayName,
  lasting,
  exactly,
  moment,
  nowSeconds,
} from './time'

const at = (...parts) => new Date(...parts).getTime() / 1000
const DAY = 86_400

test('a time is written on one clock, the 24 hour one', () => {
  expect(clockTime(at(2026, 11, 21, 16, 39))).toBe('16:39')
  expect(clockTime(at(2026, 11, 21, 0, 5))).toBe('00:05')
})

test('a day of another year says which', () => {
  const now = at(2026, 11, 21, 16, 0)
  expect(moment(at(2026, 11, 21, 9, 5), now)).toBe('09:05')
  expect(moment(at(2026, 8, 24), now)).not.toContain('2026')
  expect(moment(at(2025, 8, 24), now)).toContain('2025')
  const year = new Date().getFullYear()
  expect(dateName(at(year, 0, 5))).not.toContain(String(year))
  expect(dateName(at(year - 1, 0, 5))).toContain(String(year - 1))
  expect(dayName(at(year - 1, 0, 5))).toContain(String(year - 1))
})

test('the exact time has its year, seconds and zone', () => {
  const said = exactly(at(2026, 11, 21, 16, 39, 7))
  expect(said).toContain('2026')
  expect(said).toContain('16:39:07')
  expect(said).toMatch(/GMT|UTC|[A-Z]{3}/)
})

test('how long ago, until a month has passed; then its date', () => {
  expect(ago(1)).toBe('just now')
  expect(ago(300)).toBe('5m ago')
  expect(ago(29 * DAY)).toBe('29d ago')
  expect(ago(400 * DAY)).toBe(dateName(nowSeconds() - 400 * DAY))
})

test('a reader who asked for clock times gets them', () => {
  expect(ago(400 * DAY, 'clock')).toBe(dateName(nowSeconds() - 400 * DAY))
  expect(ago(3 * DAY, 'clock')).toMatch(/\d\d:\d\d$/)
})

test('how long something took is never "now"', () => {
  expect(lasting(0.4)).toBe('0s')
  expect(lasting(3)).toBe('3s')
  expect(lasting(300)).toBe('5m')
})
