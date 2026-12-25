import { expect, test } from 'bun:test'
import { initials, letters } from './initials'

test('apps that share a first word have letters of their own', () => {
  const names = ['Tideway Pay', 'Tideway Business', 'FlutterShop', 'x', ' ']
  expect(names.map(letters)).toEqual(['TP', 'TB', 'FL', 'X', ''])
})

test('an emoji stays whole', () => {
  expect([letters('🚀 Rocket'), letters('👩‍💻'), initials('🚀 Ann')]).toEqual([
    '🚀R',
    '👩‍💻',
    '🚀A',
  ])
})
