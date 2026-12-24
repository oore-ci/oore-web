import { expect, test } from 'bun:test'
import { scaleTop } from './chart-scale'

test('a scale ends just over the tallest day', () => {
  expect([0, 1, 3, 4, 34, 43, 60, 61, 200, 950].map(scaleTop)).toEqual([
    3, 3, 3, 4, 40, 45, 60, 75, 200, 1000,
  ])
  for (let most = 5; most < 5000; most += 7) {
    expect(scaleTop(most)).toBeGreaterThanOrEqual(most)
    expect(scaleTop(most)).toBeLessThan(most * 1.7)
    expect(scaleTop(scaleTop(most))).toBe(scaleTop(most))
  }
})
