import { expect, test } from 'bun:test'
import { letters } from './initials'

test('apps that share a first word have letters of their own', () => {
  const names = ['Tideway Pay', 'Tideway Business', 'FlutterShop', 'x', ' ']
  expect(names.map(letters)).toEqual(['TP', 'TB', 'FL', 'X', ''])
})
