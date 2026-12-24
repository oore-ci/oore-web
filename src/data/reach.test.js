import { expect, test } from 'bun:test'
import { asOfSeconds, BESIDE } from './as-of'
import { waitBefore } from './reach-rules'

const asked = (status, at, meta, data = {}) => ({
  state: { status, data, dataUpdatedAt: at },
  observers: [{ options: { meta } }],
})

test('a page whose answers are fresh has no age', () => {
  expect(asOfSeconds([asked('success', 5000)], false)).toBeUndefined()
})

test('a refresh that failed dates the page by its oldest answer', () => {
  const page = [
    asked('success', 9000),
    asked('error', 7000),
    asked('error', 5000),
  ]
  expect(asOfSeconds(page, false)).toBe(5)
})

test('what never answered, or belongs to the sidebar, dates nothing', () => {
  const never = {
    state: { status: 'error', data: undefined, dataUpdatedAt: 0 },
    observers: [{ options: {} }],
  }
  expect(asOfSeconds([never], false)).toBeUndefined()
  expect(asOfSeconds([asked('error', 5000, BESIDE)], false)).toBeUndefined()
})

test('while the daemon is away the page is as old as its last answer', () => {
  const page = [asked('success', 9000), asked('success', 7000)]
  expect(asOfSeconds(page, true)).toBe(9)
  expect(asOfSeconds([], true)).toBeUndefined()
})

test('a daemon that is away is asked again, ever more rarely', () => {
  expect(waitBefore(0, false)).toBe(2000)
  expect(waitBefore(1, false)).toBe(3000)
  expect(waitBefore(20, false)).toBe(5000)
  expect(waitBefore(0, true)).toBe(30_000)
})
