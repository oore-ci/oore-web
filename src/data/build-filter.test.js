import assert from 'node:assert/strict'
import { test } from 'bun:test'
import {
  AS_ASKED,
  NOTHING_ASKED,
  periodLine,
  whenAsked,
  whenChoices,
  appChoices,
  askedFrom,
  askedLine,
  askedQuery,
  askedWords,
  isAsked,
  personChoices,
} from './build-filter.ts'

const apps = [
  { id: 'p2', name: 'NativePayments' },
  { id: 'p1', name: 'FlutterShop' },
]

test('the address says what the list is narrowed to', () => {
  assert.equal(isAsked(NOTHING_ASKED), false)
  const asked = askedFrom({
    app: 'p1',
    branch: [' main ', 'x'],
    by: 'Mona Lisa',
  })
  assert.deepEqual(asked, {
    ...NOTHING_ASKED,
    app: 'p1',
    branch: 'main',
    by: 'Mona Lisa',
  })
  assert.equal(isAsked(asked), true)
  assert.equal(isAsked(askedFrom({})), false)
})

test('only the parts that narrow are asked for', () => {
  const sent = (query) =>
    Object.fromEntries(Object.entries(query).filter(([, value]) => value))
  assert.deepEqual(
    sent(askedQuery(askedFrom({ branch: 'main', how: 'push', from: '99' }))),
    { branch: 'main', trigger: 'push', created_after: 99 },
  )
  assert.deepEqual(
    sent(askedWords({ ...NOTHING_ASKED, app: 'p1', branch: '  ' })),
    { app: 'p1' },
  )
})

test('an address someone typed wrong narrows nothing', () => {
  assert.equal(
    isAsked(askedFrom({ pipeline: 'x', how: 'magic', from: 'now', to: '-4' })),
    false,
  )
})

test('a time is asked for by name, and one from a link is kept', () => {
  const NOW = new Date(2026, 11, 22, 12).getTime() / 1000
  const asked = { ...NOTHING_ASKED, from: NOW - 1800, to: NOW }
  assert.equal(periodLine(asked.from, asked.to, NOW), '11:30 to 12:00')
  assert.equal(periodLine(NOW - 1800, 0, NOW), 'Since 11:30')
  assert.equal(whenChoices(asked, NOW)[1].title, '11:30 to 12:00')
  assert.equal(whenChoices(NOTHING_ASKED, NOW).length, 4)
  assert.deepEqual(whenAsked(AS_ASKED, asked, NOW), {
    from: asked.from,
    to: asked.to,
  })
  assert.deepEqual(whenAsked('day', asked, NOW), { from: NOW - 86_400, to: 0 })
  assert.deepEqual(whenAsked('any', asked, NOW), { from: 0, to: 0 })
})

test('the page names the filter in a line', () => {
  assert.equal(
    askedLine(
      { ...NOTHING_ASKED, app: 'p1', branch: 'main', by: 'Mona Lisa' },
      apps,
      [],
      0,
    ),
    'FlutterShop · main · Mona Lisa',
  )
  assert.equal(
    askedLine(
      { ...NOTHING_ASKED, app: 'gone', branch: '', by: '' },
      apps,
      [],
      0,
    ),
    'One app',
  )
  assert.equal(
    askedLine({ ...NOTHING_ASKED, app: '', branch: '', by: '' }, apps, [], 0),
    undefined,
  )
})

test('apps are picked by name, after every app', () => {
  assert.deepEqual(
    appChoices(apps).map((choice) => choice.title),
    ['Every app', 'FlutterShop', 'NativePayments'],
  )
})

test('people are picked by name, and never by the address behind it', () => {
  const named = (email) => (email === 'zoe@acme.dev' ? 'Ana Zoe' : email)
  assert.deepEqual(personChoices(['kim', 'zoe@acme.dev'], '', named), [
    { id: 'anyone', title: 'Anyone' },
    { id: 'zoe@acme.dev', title: 'Ana Zoe' },
    { id: 'kim', title: 'kim' },
  ])
  assert.equal(
    askedLine({ ...NOTHING_ASKED, by: 'zoe@acme.dev' }, [], [], 0, named),
    'Ana Zoe',
  )
})

test('people are picked after anyone, and the one asked for stays', () => {
  assert.deepEqual(
    personChoices(['ana', 'sam'], '').map((choice) => choice.title),
    ['Anyone', 'ana', 'sam'],
  )
  assert.deepEqual(
    personChoices(['ana'], 'kim').map((choice) => choice.id),
    ['anyone', 'ana', 'kim'],
  )
})
