import { expect, test } from 'bun:test'
import { forColleague, verdictOf, whyFailed } from './why-failed'

const build = (number, over = {}) => ({
  id: `b${number}`,
  build_number: number,
  status: 'failed',
  branch: 'main',
  commit_sha: `c${number}`,
  config_snapshot: {},
  step_results: [{ name: 'test', status: 'failed' }],
  ...over,
})
const runs = (...states) => states.map((status) => ({ status }))
const failure = (name, over = {}) => ({
  name,
  step: 'test',
  suite: 'a_test.dart',
  flaky: false,
  history: runs('passed', 'failed'),
  ...over,
})
const passed = { status: 'succeeded', step_results: [] }

const verdict = (over = {}) =>
  verdictOf({
    build: build(46),
    hint: null,
    tests: undefined,
    earlier: [],
    ...over,
  })

test('a commit that succeeded before is likely flaky, before all else', () => {
  const same = build(45, { ...passed, commit_sha: 'c46' })
  expect(
    verdict({ earlier: [same], tests: { failures: [failure('a')] } }),
  ).toBe('This commit succeeded as #45. Likely flaky.')
  // On another branch, or as other work, it proves nothing here.
  for (const other of [{ branch: 'dev' }, { workflow: 'adhoc' }]) {
    expect(verdict({ earlier: [{ ...same, ...other }] })).toBeUndefined()
  }
})

test('"every test is flaky" needs to know every one of them', () => {
  const failures = [failure('a', { flaky: true })]
  expect(verdict({ tests: { failures, summary: { failed: 1 } } })).toBe(
    'Every failed test is flaky. Re-run may pass.',
  )
  expect(
    verdict({ tests: { failures, summary: { failed: 2 } } }),
  ).toBeUndefined()
})

test('a new failure is named beside the flaky ones', () => {
  const flaky = failure('b', { flaky: true })
  expect(verdict({ tests: { failures: [flaky, failure('a')] } })).toBe(
    'New failure. 1 other failed test is flaky.',
  )
  // It failed in the build before as well.
  const old = failure('a', { history: runs('failed', 'failed') })
  expect(verdict({ tests: { failures: [flaky, flaky, old] } })).toBe(
    '2 other failed tests are flaky.',
  )
})

test('the runner, then what the build before did', () => {
  expect(verdict({ hint: { category: 'disk' } })).toBe(
    'Looks like the runner or network.',
  )
  expect(verdict({ earlier: [build(45)] })).toBe('Also failed in #45.')
  expect(
    verdict({
      earlier: [
        build(45, { step_results: [{ name: 'other', status: 'failed' }] }),
      ],
    }),
  ).toBeUndefined()
  expect(verdict({ earlier: [build(45, passed)] })).toBe(
    '#45 succeeded. New in this commit.',
  )
  // The commit of the one called off may have broken it.
  const off = build(45, { status: 'canceled' })
  expect(verdict({ earlier: [off, build(44, passed)] })).toBeUndefined()
  expect(verdict({ earlier: [off, build(44)] })).toBe('Also failed in #44.')
  expect(
    verdict({ earlier: [build(45, { status: 'running' })] }),
  ).toBeUndefined()
})

const step = (contents, status = 'failed') => ({
  name: 'test',
  title: 'test',
  status,
  command: undefined,
  result: undefined,
  lines: contents.map((content, sequence) => ({ content, sequence })),
})
const why = (over = {}) =>
  whyFailed({
    build: build(46),
    steps: [step(['$ flutter test', 'error: no such file'])],
    read: true,
    hint: null,
    tests: { failures: [] },
    earlier: [],
    ...over,
  })

test('the failed test leads, with four lines at most', () => {
  const told = why({
    steps: [step(['00:05 +1 -1: a_test.dart: Card [E]'])],
    tests: { failures: [failure('Card', { message: '1\n2\n3\n4' })] },
  })
  expect(told.code).toBe('Card\n1\n2\n3')
  expect(told.at).toEqual({ step: 'test', line: 1 })
  expect(told.brief).toBe('Card')
})

test('without one the line leads, then what it means and what mends it', () => {
  const told = why({
    hint: {
      category: 'dart',
      cause: 'pub is stuck.',
      fix: 'Run `pub get`',
      line: 'error: no such file',
      sequence: 1,
    },
  })
  expect(told).toMatchObject({
    code: 'error: no such file',
    means: 'pub is stuck. Run `pub get`.',
    at: { step: 'test', line: 2 },
    brief: 'pub is stuck',
  })
  // The daemon's last resort says nothing a person does not see.
  expect(
    why({ hint: { category: 'other', cause: 'Stopped here.', line: 'x' } })
      .means,
  ).toBeUndefined()
})

test('what is not known is never said to be nothing', () => {
  expect(why({ tests: null }).means).toBe('Tests did not load.')
  const silent = { steps: [step([])] }
  expect(why({ ...silent, read: false }).means).toBeUndefined()
  expect(why(silent).means).toBe('test stopped and wrote nothing.')
  const timedOut = build(46, {
    status: 'timed_out',
    config_snapshot: { timeout_secs: 1800 },
  })
  expect(why({ build: timedOut }).means).toBe('Ran longer than 30m.')
})

test('a message for a colleague reads in any chat', () => {
  expect(
    forColleague('Shop', build(46), 'Failed at test', 'Card', 'http://o/b'),
  ).toBe('Shop #46 failed at test: Card\nhttp://o/b')
})
