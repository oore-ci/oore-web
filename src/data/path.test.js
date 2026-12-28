import { describe, expect, test } from 'bun:test'
import {
  channelOptions,
  channelSent,
  goesToReview,
  keyOf,
  named,
  newStep,
  policy,
  sharesOf,
  stepEdit,
  stepError,
  stepLine,
  trackOf,
} from './path'

const beta = {
  id: 'env',
  name: 'Beta',
  store: 'google_play',
  track: 'open',
  approval_required: true,
  rollout_policy: {
    steps: [0.5, 1],
    interval_hours: 12,
    crash_rate_threshold: 0.02,
  },
}

describe('the channel of a step', () => {
  const channel = (id, more) => ({ id, name: id, enabled: true, ...more })

  test('is one that may hear about the app', () => {
    const titles = channelOptions(
      [
        channel('everyone'),
        channel('ours', { project_id: 'app', enabled: false }),
        channel('theirs', { project_id: 'other' }),
      ],
      'app',
    ).map((option) => option.title)
    expect(titles).toEqual([
      'Every matching channel',
      'everyone',
      'ours (turned off)',
    ])
  })

  test('stays on the list when it moved to another app', () => {
    const now = channel('theirs', { project_id: 'other' })
    expect(channelOptions([now], 'app', now).at(-1)?.id).toBe('theirs')
  })

  test('is sent only when it changes', () => {
    const edit = stepEdit({ ...beta, notification_channel: channel('a') })
    expect(channelSent(edit)).toBe(undefined)
    expect(channelSent({ ...edit, channel: '' })).toBe('')
    expect(channelSent({ ...newStep(), channel: 'b' })).toBe('b')
    expect(channelSent(newStep())).toBe(undefined)
  })
})

describe('a step of the path', () => {
  test('says its track, who lets releases through and how it opens', () => {
    expect(stepLine(beta)).toBe(
      'Open testing · needs approval · 50%, 100% every 12h · stops at 2% crashes',
    )
    expect(
      stepLine({ ...beta, track: 'internal', approval_required: false }),
    ).toBe('Internal testing · stops at 2% crashes')
    // A step that is called what its track is does not say so twice.
    expect(stepLine({ ...beta, name: 'Open testing' })).toStartWith(
      'Needs approval',
    )
  })

  test('is written down as people type it', () => {
    expect(stepEdit(beta)).toMatchObject({
      track: 'open',
      shares: '50, 100',
      crashes: 2,
      group: '',
    })
    expect(stepEdit({ ...beta, track: 'friends' })).toMatchObject({
      track: 'closed',
      group: 'friends',
    })
    expect(
      stepEdit({ ...beta, store: 'app_store', track: 'Internal' }),
    ).toMatchObject({ track: 'testflight', group: 'Internal' })
  })

  test('keeps the rollout and the track of open testing by its other name', () => {
    const edit = stepEdit({ ...beta, track: 'beta' })
    expect(trackOf(edit)).toBe('beta')
    expect(policy(edit).steps).toEqual([0.5, 1])
  })

  test('goes to review only in the App Store', () => {
    expect(goesToReview(newStep())).toBe(false)
    const apple = { ...newStep(), store: 'app_store', track: 'app_store' }
    expect(goesToReview(apple)).toBe(true)
    expect(goesToReview({ ...apple, track: 'testflight' })).toBe(false)
  })

  test('says what is missing, at the field it is missing from', () => {
    expect(stepError(newStep())?.[0]).toBe('name')
    const named = { ...newStep(), name: 'Live' }
    expect(stepError(named)).toBeUndefined()
    expect(
      stepError({ ...named, track: 'production', shares: '50, 20' })?.[0],
    ).toBe('shares')
    expect(
      stepError({ ...named, store: 'app_store', track: 'testflight' })?.[0],
    ).toBe('group')
  })
})

test('shares climb to everyone', () => {
  expect(sharesOf('5, 20, 100')).toEqual([0.05, 0.2, 1])
  expect(sharesOf('10% 50%')).toEqual([0.1, 0.5, 1])
  expect(sharesOf('')).toBeUndefined()
  expect(sharesOf('0, 100')).toBeUndefined()
  expect(sharesOf('50, 150')).toBeUndefined()
})

test('a name becomes a key nothing else has', () => {
  expect(keyOf('Beta testers', [])).toBe('beta-testers')
  expect(keyOf('Beta', ['beta', 'beta-2'])).toBe('beta-3')
  expect(keyOf('2nd', [])).toBe('nd')
  expect(keyOf('***', [])).toBe('step')
})

test('releases an App Store step early only within limits someone typed', () => {
  const store = {
    ...beta,
    store: 'app_store',
    track: 'app_store',
    rollout_policy: { steps: [0.01, 1], interval_hours: 24 },
  }
  expect(stepEdit(store).early).toBe(false)
  expect(policy(stepEdit(store)).phased_release_policy).toBeUndefined()

  const early = { ...stepEdit(store), early: true }
  expect(stepError(early)?.[0]).toBe('earlyHangs')
  expect(stepError({ ...early, earlyHangs: 2 })?.[0]).toBe('earlyLaunch')
  const whole = { ...early, earlyHangs: 2, earlyLaunch: 800 }
  expect(stepError(whole)).toBeUndefined()
  expect(stepError({ ...whole, earlyDay: 1 })?.[0]).toBe('earlyDay')
  expect(stepError({ ...whole, shares: '100' })?.[0]).toBe('shares')

  const saved = { ...store, rollout_policy: policy(whole) }
  expect(saved.rollout_policy.phased_release_policy).toEqual({
    min_day: 3,
    max_hang_rate: 2,
    max_launch_time_ms: 800,
  })
  expect(stepEdit(saved)).toEqual(whole)
  expect(stepLine(saved)).toEndWith('to everyone from day 3 when healthy')
  // Google Play has no such thing, whatever the sheet held before.
  expect(
    policy({ ...whole, store: 'google_play', track: 'production' })
      .phased_release_policy,
  ).toBeUndefined()
})

test('a step without a name goes by its group or its track', () => {
  const step = newStep()
  expect(named(step).name).toBe('Internal testing')
  const flight = { ...step, store: 'app_store', track: 'testflight' }
  expect(named({ ...flight, group: 'QA' }).name).toBe('QA')
  expect(named({ ...flight, track: 'app_store', group: 'QA' }).name).toBe(
    'App Store',
  )
  expect(named({ ...step, name: 'Beta' }).name).toBe('Beta')
  // One that is there already is asked for its name.
  expect(stepError(named({ ...step, id: 'env' }))[0]).toBe('name')
})
