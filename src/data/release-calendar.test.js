import { expect, test } from 'bun:test'
import { monthDays, monthName } from './release-calendar'

const at = (...parts) => new Date(...parts).getTime() / 1000
const now = at(2026, 11, 25, 12, 0)
const entry = (more) => ({
  kind: 'submission',
  at: at(2026, 11, 28, 9, 0),
  project_id: 'p',
  project_name: 'Shop',
  release_id: 'r',
  store: 'app_store',
  track: 'app_store',
  version_name: '2.5.1',
  release_state: 'blocked',
  submission_status: 'scheduled',
  ...more,
})

test('a month is whole weeks from Monday', () => {
  const days = monthDays(now, 0, [])
  expect(monthName(now, 0)).toBe('December 2026')
  expect(days).toHaveLength(35)
  expect(days[0]).toMatchObject({ number: 30, outside: true })
  expect(days[1]).toMatchObject({ number: 1, outside: false })
  expect(days.filter((day) => day.today).map((day) => day.number)).toEqual([25])
  expect(monthName(now, 1)).toBe('January 2027')
})

test('every month has each of its days once', () => {
  for (let offset = -14; offset < 14; offset++) {
    const inside = monthDays(now, offset, []).filter((day) => !day.outside)
    expect(inside.map((day) => day.number)).toEqual(
      inside.map((_, index) => index + 1),
    )
    expect(inside.length).toBeGreaterThanOrEqual(28)
  }
})

test('an entry stands on its day in the reader zone, with its time', () => {
  const days = monthDays(now, 0, [
    entry(),
    entry({ release_id: 'late', at: at(2026, 11, 28, 23, 59) }),
    entry({ release_id: 'far', at: at(2027, 2, 1) }),
  ])
  const day = days.find((each) => each.number === 28 && !each.outside)
  expect(day.marks.map((mark) => mark.note)).toEqual([
    'Submits for review 09:00',
    'Submits for review 23:59',
  ])
  expect(day.marks[0]).toMatchObject({
    title: 'Shop 2.5.1',
    href: '/releases/r',
  })
  expect(days.flatMap((each) => each.marks)).toHaveLength(2)
})
