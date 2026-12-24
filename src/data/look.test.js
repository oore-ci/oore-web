import { expect, test } from 'bun:test'
import { lookFrom, themeFrom } from './look'

const FIRST = {
  density: 'comfortable',
  times: 'relative',
  keys: true,
  accent: 'orange',
  apps: false,
  machines: false,
  shut: false,
  slim: true,
  folded: false,
  tells: false,
}

test('a browser that kept nothing, or nonsense, shows Oore as it comes', () => {
  expect(lookFrom(null)).toEqual(FIRST)
  expect(lookFrom('{')).toEqual(FIRST)
  expect(lookFrom('[]')).toEqual(FIRST)
})

test('one choice that cannot be read does not lose the others', () => {
  expect(lookFrom('{"density":"tiny","times":"clock","keys":false}')).toEqual({
    ...FIRST,
    times: 'clock',
    keys: false,
  })
})

test('a theme is light, dark or the system', () => {
  expect(themeFrom('dark')).toBe('dark')
  expect(themeFrom('sepia')).toBe('system')
  expect(themeFrom(null)).toBe('system')
})
