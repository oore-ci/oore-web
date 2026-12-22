import { expect, test } from 'bun:test'
import { tabTitle } from './on-screen'

const page = (over) => ({
  name: '#142',
  title: 'Fix login',
  thing: true,
  acts: () => [],
  ...over,
})

test('the tab names the thing, its app and Oore', () => {
  expect(tabTitle(page({ app: 'FlutterShop' }))).toBe(
    '#142 · FlutterShop · Oore',
  )
  expect(tabTitle(page({ progress: '62%', app: 'FlutterShop' }))).toBe(
    '62% · #142 · FlutterShop · Oore',
  )
  expect(tabTitle(page({ name: 'Home' }))).toBe('Home · Oore')
  expect(tabTitle(undefined)).toBe('Oore')
})
