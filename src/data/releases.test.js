import { describe, expect, test } from 'bun:test'
import {
  byTrack,
  crashLine,
  destination,
  historyTitle,
  liveReleases,
  movingReleases,
  nextStep,
  offered,
  releaseLine,
  releaseSays,
  releaseState,
  rolloutError,
  schedule,
  standing,
  stateLabel,
  stopsOf,
  storeSaid,
  trackTitle,
  versionLabel,
} from './releases'

const NOW = 1_800_000_000
const release = (over) => ({
  allowed_actions: [],
  awaiting_approval: false,
  health: 'healthy',
  rollout_fraction: 0.05,
  state: 'rolling',
  store: 'google_play',
  track: 'production',
  version_name: '2.5.0',
  version_code: 143,
  policy: {},
  ...over,
})

describe('releases in words', () => {
  test('version and destination', () => {
    expect(versionLabel(release({}))).toBe('2.5.0 (143)')
    expect(versionLabel({ version_name: null })).toBe('Unversioned')
    expect(destination(release({}))).toBe('Google Play · production')
    expect(destination({ store: 'app_store', track: 'Beta' })).toBe(
      'TestFlight · Beta',
    )
    expect(destination({ store: 'app_store', track: 'app_store' })).toBe(
      'App Store',
    )
  })

  test('the next step of a rollout names the share and when', () => {
    expect(
      nextStep(release({ next_fraction: 0.2, next_step_at: NOW + 7200 }), NOW),
    ).toBe('20% in 2h')
    expect(nextStep(release({ auto_rollout: false }), NOW)).toBe(
      'No schedule; raise it when ready',
    )
    expect(nextStep(release({ state: 'paused' }), NOW)).toBe(
      'Held at 5% until resumed',
    )
    expect(
      nextStep(
        release({
          store: 'app_store',
          state: 'in_review',
          store_status: 'IN_REVIEW',
        }),
        NOW,
      ),
    ).toBe('Apple is reviewing it')
  })

  test('a store refusal is what the row says and how it is drawn', () => {
    const refused = release({ store_error: 'Missing export compliance' })
    expect(stateLabel(refused)).toBe('Needs attention')
    expect(releaseState(refused)).toBe('bad')
    expect(nextStep(refused, NOW)).toBe('Fix the issue in the store')
    expect(releaseState(release({ awaiting_approval: true }))).toBe('need')
    expect(releaseState(release({ state: 'complete' }))).toBe('ok')
    expect(releaseState(release({}))).toBe('run')
  })

  test('what moves a release on leads, and what halts it is beside', () => {
    expect(
      offered(release({ allowed_actions: ['halt', 'pause', 'raise'] })),
    ).toEqual({ lead: 'raise', stop: 'halt', rest: ['pause'] })
    expect(offered(release({ allowed_actions: ['halt'] }))).toEqual({
      lead: undefined,
      stop: 'halt',
      rest: [],
    })
  })

  test('a rollout only moves up, and not past everyone', () => {
    expect(rolloutError(5, 0.05)).toBe('Enter more than the current 5%')
    expect(rolloutError(120, 0.05)).toBe('Enter 100% or less')
    expect(rolloutError(20, 0.05)).toBeUndefined()
  })

  test('history and crash rate', () => {
    expect(
      historyTitle({
        from_fraction: 0.05,
        to_fraction: 0.2,
        to_state: 'rolling',
      }),
    ).toBe('5% to 20%')
    expect(historyTitle({ to_state: 'uploading' })).toBe('Created')
    expect(historyTitle({ from_state: 'rolling', to_state: 'paused' })).toBe(
      'Paused',
    )
    expect(
      crashLine(release({ crash_rate: 0.0042, crash_rate_threshold: 0.01 })),
    ).toBe('0.42%, limit 1%')
    expect(crashLine(release({}))).toBeUndefined()
  })

  test('a line for a list', () => {
    expect(trackTitle(release({ track: 'open' }))).toBe('Open testing')
    expect(trackTitle({ store: 'app_store', track: 'Beta' })).toBe(
      'TestFlight · Beta',
    )
    expect(
      standing(release({ rollout_fraction: 0.2, next_fraction: 0.5 }), NOW),
    ).toBe('20% · Next: 50%')
    expect(
      standing(
        release({
          state: 'halted',
          rollout_fraction: 0.5,
          crash_rate: 0.024,
          crash_rate_threshold: 0.02,
        }),
        NOW,
      ),
    ).toBe('Halted at 50% · Crash rate 2.4%, limit 2%')
    expect(standing(release({ state: 'complete' }), NOW)).toBe(
      'Live for all users',
    )
  })

  test('the newest release leads each track', () => {
    const sorted = byTrack([
      release({ id: 'old', created_at: 1 }),
      release({ id: 'new', created_at: 2 }),
      release({ id: 'ios', created_at: 1, store: 'app_store', track: 'Beta' }),
    ])
    expect(sorted.play.map((one) => one.id)).toEqual(['new'])
    expect(sorted.appStore.map((one) => one.id)).toEqual(['ios'])
    expect(sorted.earlier.map((one) => one.id)).toEqual(['old'])
  })

  test('steps ahead and what the store said', () => {
    const staged = release({
      rollout_fraction: 0.2,
      policy: { steps: [0.05, 0.2, 0.5, 1], interval_hours: 24 },
    })
    expect(schedule(staged)).toBe('50%, 100% every 24h')
    expect(schedule({ ...staged, auto_rollout: false })).toBeUndefined()
    expect(schedule(release({ rollout_fraction: 1 }))).toBeUndefined()
    expect(
      storeSaid(release({ state: 'rejected', state_reason: 'One\n- two\n' })),
    ).toEqual(['One', '- two'])
    expect(
      storeSaid(release({ state: 'complete', state_reason: 'Done' })),
    ).toEqual([])
  })
})

describe('releases of every app', () => {
  const NOW = 1_800_000_000
  const of = (over) =>
    release({
      project_id: 'p',
      project_name: 'Shop',
      store: 'google_play',
      track: 'production',
      state: 'complete',
      health: 'unknown',
      rollout_fraction: 1,
      created_at: NOW - 100,
      updated_at: NOW - 100,
      ...over,
    })

  test('what is stopped leads, then the furthest along', () => {
    const moving = movingReleases([
      of({ id: 'done' }),
      of({ id: 'fifth', state: 'rolling', rollout_fraction: 0.2 }),
      of({ id: 'half', state: 'rolling', rollout_fraction: 0.5 }),
      of({ id: 'halted', state: 'halted', rollout_fraction: 0.1 }),
    ])
    expect(moving.map((each) => each.id)).toEqual(['halted', 'half', 'fifth'])
  })

  test('live is the newest finished release of a track', () => {
    const live = liveReleases([
      of({ id: 'old', updated_at: NOW - 900 }),
      of({ id: 'new' }),
      of({ id: 'beta', track: 'beta', updated_at: NOW - 500 }),
      of({ id: 'rolling', state: 'rolling' }),
    ])
    expect(live.map((each) => each.id)).toEqual(['new', 'beta'])
  })

  test('a rollout draws its share; a stopped one says so too', () => {
    const rolling = releaseLine(
      of({ state: 'rolling', rollout_fraction: 0.2 }),
      NOW,
    )
    expect(rolling).toMatchObject({ share: 0.2, bad: false, said: undefined })
    const halted = releaseLine(
      of({ state: 'halted', rollout_fraction: 0.5 }),
      NOW,
    )
    expect(halted).toMatchObject({ share: 0.5, bad: true, said: 'Halted' })
    expect(releaseLine(of({ state: 'in_review' }), NOW).share).toBeUndefined()
  })

  test('a release reads as a sentence', () => {
    expect(
      releaseSays(of({ state: 'rolling', rollout_fraction: 0.2 }), NOW).title,
    ).toBe('2.5.0 is with 20% of users')
    expect(
      releaseSays(
        of({
          state: 'halted',
          rollout_fraction: 0.5,
          crash_rate: 0.024,
          crash_rate_threshold: 0.02,
          track: 'open',
        }),
        NOW,
      ),
    ).toEqual({
      title: '2.5.0 stopped at 50%',
      meta: 'Open testing, crash rate 2.4%',
    })
    // Held by a person, not by its crashes.
    expect(
      releaseSays(
        of({
          state: 'halted',
          crash_rate: 0.004,
          crash_rate_threshold: 0.02,
          track: 'open',
        }),
        NOW,
      ).meta,
    ).toBe('Open testing, until somebody resumes it')
    expect(releaseSays(of({}), NOW).title).toBe('2.5.0 is live')
    const apple = (store_status) =>
      releaseSays(
        of({ store: 'app_store', state: 'in_review', store_status }),
        NOW,
      ).title
    expect(apple('IN_REVIEW')).toBe('2.5.0 is in review')
    expect(apple('WAITING_FOR_REVIEW')).toBe('2.5.0 waits for review')
    expect(apple('PREPARE_FOR_SUBMISSION')).toBe('2.5.0 is not submitted yet')
  })

  test('a rollout has a stop for each step, and stands on one', () => {
    const stops = stopsOf(
      of({
        state: 'rolling',
        rollout_fraction: 0.2,
        policy: { steps: [0.05, 0.2, 0.5, 1], interval_hours: 24 },
      }),
      NOW,
    )
    expect(stops.map((stop) => stop.is)).toEqual([
      'done',
      'now',
      'next',
      'next',
    ])
  })
})
