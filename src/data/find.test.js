import { expect, test } from 'bun:test'
import { best, filled, fit } from './find'

const item = (title, more) => ({ id: title, title, ...more })

test('the better a name fits, the higher it ranks', () => {
  const build = item('#142 Fix login', { of: 'FlutterShop', also: 'main' })
  expect(fit(build, '#142')).toBe(4)
  expect(fit(build, '142')).toBe(3)
  expect(fit(build, 'log fix')).toBe(3)
  expect(fit(build, 'flutter fix')).toBe(2)
  expect(fit(build, 'android')).toBe(0)
  expect(fit(item('Builds'), 'builds')).toBe(5)
  expect(fit(build, '')).toBe(1)
  expect(fit(build, '/')).toBe(0)
})

test('the best few, ties in the order they came', () => {
  const items = [
    item('Release notes'),
    item('Android Release'),
    item('Releases'),
    item('iOS Release'),
  ]
  expect(best(items, 'release', 3).map((each) => each.title)).toEqual([
    'Release notes',
    'Releases',
    'Android Release',
  ])
})

test('a kind with nothing found has no heading', () => {
  expect(
    filled([
      { title: 'Apps', items: [] },
      { title: 'Builds', items: [item('#1')] },
    ]).map((group) => group.title),
  ).toEqual(['Builds'])
})
