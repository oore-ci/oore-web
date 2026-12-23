import { expect, test } from 'bun:test'
import { placesFrom, withRecent } from './kept-places'

test('only addresses inside Oore are kept', () => {
  expect(
    placesFrom(
      JSON.stringify([
        { title: 'FlutterShop', href: '/apps/1' },
        { title: 'Elsewhere', href: 'https://example.com' },
        { title: 'Also elsewhere', href: '//example.com' },
        { title: 'No address' },
      ]),
    ),
  ).toEqual([{ title: 'FlutterShop', href: '/apps/1' }])
  expect(placesFrom('nonsense')).toEqual([])
  expect(placesFrom(null)).toEqual([])
})

test('what was opened last leads, once, and the list ends', () => {
  const place = (n) => ({ title: `#${n}`, href: `/builds/${n}` })
  const three = [place(1), place(2), place(3)]
  expect(withRecent(three, place(3), 3)).toEqual([place(3), place(1), place(2)])
  expect(withRecent(three, place(4), 3)).toEqual([place(4), place(1), place(2)])
})
