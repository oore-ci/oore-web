import { expect, test } from 'bun:test'
import { inPlace, keepPlaces } from './steady'

const id = (item) => item.id
const urgent = (item) => item.is === 'bad'
const row = (id, is = 'run') => ({ id, is })
const ids = (list) => list.map(id).join(' ')

test('while a hand moves, rows stay and say the newest', () => {
  const shown = [row('a'), row('b')]
  const known = [row('new'), row('b', 'ok')]
  expect(inPlace(shown, known, id)).toEqual([row('a'), row('b', 'ok')])
})

test('a release that goes on again keeps its place', () => {
  const shown = [row('a', 'bad'), row('b', 'bad'), row('c')]
  const next = [row('b', 'bad'), row('c'), row('a')]
  expect(ids(keepPlaces(shown, next, id, urgent))).toBe('a b c')
})

test('what is new or has just gone wrong stands where the sort puts it', () => {
  const shown = [row('a', 'bad'), row('b'), row('c')]
  const next = [row('c', 'bad'), row('a', 'bad'), row('b'), row('d')]
  expect(ids(keepPlaces(shown, next, id, urgent))).toBe('c a b d')
})

test('what is gone is gone, and a first list is the sorted one', () => {
  expect(ids(keepPlaces([row('a'), row('b')], [row('b')], id, urgent))).toBe(
    'b',
  )
  expect(ids(keepPlaces([], [row('b'), row('a')], id, urgent))).toBe('b a')
})
