import { expect, test } from 'bun:test'
import { orderFrom, orderWord, pagesFrom, ranks, turned } from './table-rows'

const TITLES = ['App', 'Last build']

test('an order goes into the address and comes back', () => {
  for (const order of [
    { by: 'App', down: false },
    { by: 'Last build', down: true },
  ]) {
    expect(orderFrom(orderWord(order), TITLES)).toEqual(order)
  }
  expect(orderWord({ by: 'Last build', down: true })).toBe('-last-build')
  expect(orderWord(undefined)).toBeUndefined()
  expect(orderFrom('-gone', TITLES)).toBeUndefined()
  expect(orderFrom(undefined, TITLES)).toBeUndefined()
})

test('a heading sorts up, down, and then not at all', () => {
  const up = turned(undefined, 'App')
  expect(up).toEqual({ by: 'App', down: false })
  const down = turned(up, 'App')
  expect(down).toEqual({ by: 'App', down: true })
  expect(turned(down, 'App')).toBeUndefined()
  expect(turned(down, 'Last build')).toEqual({ by: 'Last build', down: false })
})

test('an address cannot ask for half a page', () => {
  expect(['3', '0', '-2', '1.5', 'x', undefined].map(pagesFrom)).toEqual([
    3, 1, 1, 1, 1, 1,
  ])
})

test('the spare column goes first, the name and what is kept last', () => {
  expect(ranks([{}, {}, { keep: true }, { spare: true }, {}])).toEqual([
    0, 2, 1, 4, 3,
  ])
})
