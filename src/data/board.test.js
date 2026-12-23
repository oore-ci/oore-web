import { expect, test } from 'bun:test'
import { timeLeft } from './board'

const NOW = 1_800_000_000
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
