import { expect, test } from 'bun:test'
import { askedFor, askedOf, pointsAt } from './approval-subject'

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
  expect(askedFor(raise, { release })).toBe('Raise 2.4.0 to 50%')
  expect(
    askedFor(
      { path: '/v1/releases/rel-1/halt', summary: 'Halt a release' },
      { release },
    ),
  ).toBe('Halt 2.4.0')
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

test('a list says it from the releases at hand', () => {
  const releases = [
    {
      ...release,
      id: 'rel-1',
      project_name: 'FlutterShop',
      build_id: 'b-1',
      build_number: 141,
      environment_id: 'e-1',
      environment_name: 'QA',
    },
  ]
  const promotes = (build_id) => ({
    path: '/v1/projects/p/promotions',
    project_name: 'FlutterShop',
    request_body: { build_id, environment_id: 'e-1' },
    summary: 'Promote a build',
  })
  expect(askedOf(raise, releases)).toBe('Raise FlutterShop 2.4.0 to 50%')
  expect(askedOf(promotes('b-1'), releases)).toBe(
    'Promote FlutterShop 2.4.0 to QA',
  )
  expect(askedOf(promotes('b-2'), releases)).toBe('Promote a build')
  expect(askedOf(raise, [])).toBe('Raise a store release to 50%')
})
