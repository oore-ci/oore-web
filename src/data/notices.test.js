import assert from 'node:assert/strict'
import { test } from 'bun:test'
import { marked, marksFrom, remaining, uncleared, unseen } from './notices'

const need = (key, news) => ({ key, news })
const keys = (needs) => needs.map((each) => each.key)

test('what was seen loses the dot and stays listed; what was cleared goes', () => {
  const needs = [need('a'), need('b')]
  const seen = marked({}, needs, 'seen')
  assert.deepEqual(keys(unseen(needs, seen)), [])
  assert.deepEqual(keys(uncleared(needs, seen)), ['a', 'b'])
  const cleared = marked(seen, [needs[0]], 'cleared')
  assert.deepEqual(keys(uncleared(needs, cleared)), ['b'])
  // Opening the bell again does not bring a cleared one back.
  assert.deepEqual(marked(cleared, needs, 'seen'), cleared)
})

test('a new failure of a cleared app is news again', () => {
  const marks = marked({}, [need('failing-p1', ['failed-b1'])], 'cleared')
  const again = [need('failing-p1', ['failed-b2'])]
  assert.deepEqual(keys(unseen(again, marks)), ['failing-p1'])
  assert.deepEqual(keys(uncleared(again, marks)), ['failing-p1'])
})

test('a row for many apps comes back when one more joins', () => {
  const marks = marked({}, [need('shared', ['a', 'b'])], 'cleared')
  assert.deepEqual(uncleared([need('shared', ['b'])], marks), [])
  assert.deepEqual(keys(uncleared([need('shared', ['a', 'b', 'c'])], marks)), [
    'shared',
  ])
})

test('trouble that ended is forgotten, so it is news the next time', () => {
  const runner = need('no-runner')
  const marks = marked({}, [runner, need('a')], 'cleared')
  assert.equal(remaining(marks, [runner, need('a')]), marks)
  const over = remaining(marks, [need('a')])
  assert.deepEqual(keys(unseen([runner], over)), ['no-runner'])
})

test('what did not load is listed without a dot, and cannot be cleared', () => {
  const unknown = { key: 'unknown', again: true }
  const marks = marked({}, [unknown], 'cleared')
  assert.deepEqual(unseen([unknown], marks), [])
  assert.deepEqual(uncleared([unknown], marks), [unknown])
})

test('marks nobody can read are none', () => {
  assert.deepEqual(marksFrom('{"a":1}'), {})
  assert.deepEqual(marksFrom('no'), {})
  assert.deepEqual(marksFrom(null), {})
  assert.deepEqual(marksFrom('{"a":"seen"}'), { a: 'seen' })
})
