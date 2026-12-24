import { expect, test } from 'bun:test'
import { answer, coming, unanswered } from './answer'

const said = { isError: false, data: 3, dataUpdatedAt: 9 }
const never = { isError: false, data: null, dataUpdatedAt: 9 }
/** It answered once; the last time it was asked it failed. */
const old = { isError: true, data: 3, dataUpdatedAt: 9 }
const threw = {
  isError: true,
  dataUpdatedAt: 0,
  get data() {
    throw new Error('read')
  },
}

test('an old answer is still an answer, and no answer is unknown', () => {
  expect([said, never, old, threw].map((each) => answer(each))).toEqual([
    3,
    undefined,
    3,
    undefined,
  ])
  expect([said, never, old, threw].map((each) => unanswered(each))).toEqual([
    false,
    true,
    false,
    true,
  ])
})

test('what was never asked is not unknown', () => {
  expect(unanswered(never, false)).toBe(false)
  expect(answer(said, false)).toBeUndefined()
})

test('a question that is not asked is not on its way', () => {
  expect(coming({ fetchStatus: 'fetching', isPending: true })).toBe(true)
  expect(coming({ fetchStatus: 'fetching', isPending: false })).toBe(false)
  expect(coming({ fetchStatus: 'idle', isPending: true })).toBe(false)
})
