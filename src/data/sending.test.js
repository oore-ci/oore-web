import { expect, test } from 'bun:test'
import { isGradual, newSend, playPlaces, sendAsk, storeRows } from './sending'

const NOW = 1_800_000_000
const HREFS = { build: (id) => `/builds/${id}`, release: (id) => `/r/${id}` }
const rows = (destinations, retries = [], releases = []) =>
  storeRows(releases, destinations, retries, HREFS, NOW)

test('each store says what stands between it and the build', () => {
  expect(
    rows([
      { store: 'google_play', state: 'no_file' },
      { store: 'app_store', state: 'not_connected' },
    ]).map((row) => [row.title, row.step, row.meta]),
  ).toEqual([
    ['Google Play', 'bundle', 'Needs an App Bundle, .aab'],
    ['App Store', 'send', 'Not connected yet'],
  ])
})

test('a build on its way cannot be sent twice', () => {
  const [row] = rows([
    { store: 'google_play', state: 'sending', build_id: 'b2' },
  ])
  expect(row.step).toBeUndefined()
  expect(row.badge.text).toBe('Sending')
  expect(row.href).toBe('/builds/b2')
})

test('only the last upload to the same store counts as its failure', () => {
  const failed = {
    id: 'b2',
    build_number: 12,
    status: 'failed',
    retry_steps: ['publish-play'],
  }
  const ready = [
    { store: 'google_play', state: 'ready' },
    { store: 'app_store', state: 'ready' },
  ]
  const [play, apple] = rows(ready, [failed])
  expect(play.badge.text).toBe('#12 failed')
  expect(play.step).toBe('send')
  expect(apple.badge).toBeUndefined()
  const [again] = rows(ready, [{ ...failed, status: 'succeeded' }, failed])
  expect(again.badge).toBeUndefined()
})

test('a first send reaches as few people as the app allows', () => {
  expect(newSend('google_play', []).track).toBe('internal')
  expect(newSend('app_store', []).track).toBe('testflight')
  const steps = [
    { store: 'google_play', track: 'beta' },
    { store: 'app_store', track: 'QA' },
  ]
  expect(newSend('google_play', steps).track).toBe('open')
  expect(newSend('app_store', steps)).toMatchObject({
    track: 'testflight',
    groups: 'QA',
  })
})

test("the app's own tracks are offered once, after Google's", () => {
  const own = playPlaces([
    { store: 'google_play', track: 'internal' },
    { store: 'google_play', track: 'staff' },
    { store: 'google_play', track: 'staff' },
    { store: 'app_store', track: 'QA' },
  ])
  expect(own.filter((place) => place.id === 'internal')).toHaveLength(1)
  expect(own.at(-1)).toEqual({ id: 'staff', title: 'staff' })
  expect(own.filter((place) => place.id === 'staff')).toHaveLength(1)
})

test('a share of people is asked for only where Google takes one', () => {
  const edit = { track: 'internal', groups: '', held: false, percent: 20 }
  expect(isGradual(edit)).toBe(false)
  expect(sendAsk('google_play', edit).rollout_percent).toBeUndefined()
  const live = { ...edit, track: 'production' }
  expect(sendAsk('google_play', live).rollout_percent).toBe(20)
  expect(
    sendAsk('google_play', { ...live, held: true }).rollout_percent,
  ).toBeUndefined()
  expect(
    sendAsk('google_play', { ...live, percent: 100 }).rollout_percent,
  ).toBeUndefined()
})

test('TestFlight groups are read from one line', () => {
  const edit = { held: false, percent: 100, groups: ' QA, ,Staff ' }
  expect(
    sendAsk('app_store', { ...edit, track: 'testflight' }).testflight_groups,
  ).toEqual(['QA', 'Staff'])
  expect(
    sendAsk('app_store', { ...edit, track: 'app_store' }).testflight_groups,
  ).toEqual([])
})
