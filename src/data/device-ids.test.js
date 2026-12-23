import { expect, test } from 'bun:test'
import { deviceError, shortUdid } from './device-ids'

const known = [{ name: 'Mina’s iPhone', udid: '00008110-001A2B3C4D5E6F70' }]

test('a device needs a name and an ID Apple would know', () => {
  const udid = '00008110-000A34E10C9B801E'
  expect(deviceError({ name: ' ', udid }, known)?.[0]).toBe('name')
  expect(deviceError({ name: 'QA', udid: 'F2LX' }, known)?.[0]).toBe('udid')
  expect(deviceError({ name: 'QA', udid }, known)).toBeUndefined()
  expect(deviceError({ name: 'QA', udid: 'a'.repeat(40) }, known)).toBe(
    undefined,
  )
  expect(
    deviceError({ name: 'QA', udid: known[0].udid.toLowerCase() }, known),
  ).toEqual(['udid', 'That is Mina’s iPhone'])
})

test('a long ID keeps its ends', () => {
  expect(shortUdid(known[0].udid)).toBe('00008110…6F70')
})
