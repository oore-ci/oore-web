import { expect, test } from 'bun:test'
import { askedFor, pointsAt } from './approval-subject'

const raise = {
  path: '/v1/releases/rel-1/raise',
  request_body: { fraction: 0.5, reason: 'Steady' },
  summary: 'Raise a store release to 50%',
}
const release = {
  version_name: '2.4.0',
  version_code: 141,
  rollout_fraction: 0.2,
}

test('a call says what it changes, from what to what', () => {
  expect(askedFor(raise, { release })).toBe('Raise 2.4.0 (141) from 20% to 50%')
  expect(
    askedFor(
      { path: '/v1/releases/rel-1/halt', summary: 'Halt a release' },
      { release },
    ),
  ).toBe('Halt 2.4.0 (141)')
  expect(
    askedFor(
      { path: '/v1/projects/p/promotions', summary: 'Promote a build' },
      { build: { build_number: 147 }, environment: 'Beta' },
    ),
  ).toBe('Promote #147 to Beta')
  expect(
    askedFor(
      {
        path: '/v1/projects/p/builds',
        request_body: { branch: 'main' },
        summary: 'Start a build',
      },
      { pipeline: 'Android' },
    ),
  ).toBe('Build main with Android')
})

test('what is not known keeps the words of the daemon', () => {
  expect(askedFor(raise, {})).toBe('Raise a store release to 50%')
  expect(
    askedFor(
      { path: '/v1/releases/rel-1/other', summary: 'Do something' },
      { release },
    ),
  ).toBe('Do something')
  expect(pointsAt({ ...raise, request_body: 'text' }).reason).toBe('')
})
