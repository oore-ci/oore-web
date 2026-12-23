import { expect, test } from 'bun:test'
import { atStep, stands, timeLeft } from './board'

const NOW = 1_800_000_000
test('the time left is what such a build usually takes', () => {
  expect(timeLeft(NOW - 120, 600, NOW)).toMatchObject({
    share: 0.2,
    big: '8m left',
  })
  expect(timeLeft(NOW - 120, undefined, NOW).share).toBeUndefined()
  expect(timeLeft(NOW - 660, 600, NOW)).toMatchObject({
    share: 0.95,
    over: true,
    big: '1m over',
  })
  // Its last seconds, and a few more, are neither left nor over.
  for (const ran of [590, 600, 604]) {
    expect(timeLeft(NOW - ran, 600, NOW)).toMatchObject({
      share: 0.95,
      big: 'Almost done',
    })
  }
})

const running = { status: 'running', started_at: NOW - 180, queued_at: NOW }
const said = { is: 'run', text: 'Running', meta: undefined }
const steps = [
  { title: 'Get packages', state: 'ok' },
  { title: 'Build', state: 'run' },
  { title: 'Upload', state: 'wait' },
]

test('a running build says its step, and of how many when that is known', () => {
  const told = (typical, usual) =>
    stands(running, said, typical, undefined, NOW, atStep(steps, usual))
  expect(told(600, steps)).toMatchObject({
    title: 'Build, step 2 of 3',
    share: 0.3,
  })
  expect(told(600, steps).why).toStartWith('About 7m left, ready at ')
  expect(told(60, steps).why).toBe('2m over, usually 1m')
  expect(told(undefined, [])).toMatchObject({
    title: 'Build, step 2',
    share: undefined,
    why: '3m so far',
  })
  expect(atStep([], [])).toBeUndefined()
})
