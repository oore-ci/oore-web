import { expect, test } from 'bun:test'
import { best, filled, fit, share } from './find'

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

test('another name for a thing counts as much as its own', () => {
  const storage = item('Storage', { names: 'retention cleanup' })
  expect(fit(storage, 'retention')).toBe(4)
  expect(fit(storage, 'reten')).toBe(3)
  expect(fit(item('#3 Retention days'), 'days')).toBe(3)
  expect(fit(item('Café Ledger'), 'cafe')).toBe(4)
})

test('a version is one word', () => {
  expect(fit(item('FlutterShop 2.4.0 (141)'), '2.4')).toBe(3)
  expect(fit(item('Payments 3.2.0 (44)'), '2.4.0')).toBe(0)
  expect(fit(item('app.config.json'), 'config')).toBe(3)
})

test('no kind crowds out the others, and what was named has the room first', () => {
  const many = (kind, count) =>
    Array.from({ length: count }, (_, at) => item(`${kind} shop ${at}`))
  const groups = share(
    [
      { title: 'Builds', items: many('fix', 8) },
      { title: 'Apps', items: [item('Shop'), item('Shopper')] },
      { title: 'Releases', items: many('beta', 8) },
      { title: 'People', items: [] },
    ],
    'shop',
    8,
  )
  expect(groups.map((group) => [group.title, group.items.length])).toEqual([
    ['Apps', 2],
    ['Builds', 3],
    ['Releases', 3],
  ])
})
