import { describe, expect, test } from 'bun:test'
import {
  afterRaise,
  doneSays,
  failedSays,
  heldBack,
  nameAct,
  offered,
  pageOffers,
  questionOf,
  rolloutError,
  rowOffers,
  sharesAhead,
  verbOf,
} from './release-decisions'

const release = (over) => ({
  allowed_actions: [],
  auto_rollout: true,
  awaiting_approval: false,
  health: 'healthy',
  project_name: 'FlutterShop',
  rollout_fraction: 0.2,
  state: 'rolling',
  store: 'google_play',
  track: 'production',
  version_name: '2.4.0',
  version_code: 141,
  policy: { steps: [0.05, 0.2, 0.5, 1], interval_hours: 24 },
  ...over,
})
const apple = (over) =>
  release({
    store: 'app_store',
    track: 'app_store',
    rollout_fraction: 0,
    console_url: 'https://appstoreconnect.apple.com/apps/1',
    ...over,
  })

describe('what may be done now', () => {
  test('raising leads, halting is beside it', () => {
    const rolling = release({ allowed_actions: ['halt', 'pause', 'raise'] })
    expect(offered(rolling)).toEqual({
      lead: 'raise',
      beside: 'halt',
      rest: ['pause'],
    })
    expect(rowOffers(rolling).buttons).toEqual(['halt', 'raise'])
    expect(rowOffers(rolling, true)).toEqual({
      buttons: ['halt'],
      rest: ['raise', 'pause'],
    })
    expect(offered(release({ allowed_actions: ['halt'] }))).toEqual({
      lead: undefined,
      beside: 'halt',
      rest: [],
    })
  })

  test('a refused release leads to its store, not to the same build', () => {
    const rejected = apple({
      state: 'rejected',
      store_status: 'REJECTED',
      allowed_actions: ['resubmit'],
    })
    expect(offered(rejected)).toEqual({
      lead: 'open_store',
      beside: 'resubmit',
      rest: [],
    })
    expect(verbOf(rejected, 'open_store')).toBe('Open App Store Connect')
    expect(pageOffers(rejected).beside).toBe('resubmit')
    expect(pageOffers(rejected, true)).toEqual({
      lead: 'open_store',
      beside: undefined,
      rest: ['resubmit'],
    })
    expect(rowOffers(rejected)).toEqual({
      buttons: ['open_store'],
      rest: ['resubmit'],
    })
    expect(
      offered(apple({ state: 'blocked', allowed_actions: ['retry'] })),
    ).toEqual({ lead: 'open_store', beside: 'retry', rest: [] })
    // Nowhere to send people: the second choice is the only one.
    expect(offered({ ...rejected, console_url: undefined }).lead).toBe(
      'resubmit',
    )
  })

  test('what a person took back may go again', () => {
    const pulled = apple({
      state: 'rejected',
      store_status: 'DEVELOPER_REJECTED',
      allowed_actions: ['resubmit'],
    })
    expect(offered(pulled).lead).toBe('resubmit')
    expect(verbOf(pulled, 'resubmit')).toBe('Submit for review')
  })

  test('what the store would only refuse is not offered', () => {
    // TestFlight has no App Store version to submit.
    expect(
      offered(
        apple({
          state: 'rejected',
          track: 'Beta',
          allowed_actions: ['resubmit'],
        }),
      ),
    ).toEqual({ lead: 'open_store', beside: undefined, rest: [] })
    // Oore cannot put a version back on sale.
    expect(
      offered(apple({ state: 'halted', allowed_actions: ['resume'] })),
    ).toEqual({ lead: 'open_store', beside: undefined, rest: [] })
    // Already asked, and not answered.
    expect(
      offered(
        apple({
          state: 'rejected',
          state_reason: 'Submitted the version for App Review again',
          allowed_actions: ['resubmit'],
        }),
      ),
    ).toEqual({ lead: undefined, beside: undefined, rest: [] })
  })

  test('only an approval that waits for a person asks to be released', () => {
    const approved = (store_status) =>
      offered(
        apple({
          state: 'approved',
          store_status,
          allowed_actions: ['release_now', 'pull_from_review'],
        }),
      )
    expect(approved('PENDING_DEVELOPER_RELEASE').lead).toBe('release_now')
    expect(approved('PENDING_APPLE_RELEASE')).toEqual({
      lead: undefined,
      beside: undefined,
      rest: ['release_now', 'pull_from_review'],
    })
    expect(approved('PROCESSING_FOR_DISTRIBUTION').rest).toEqual([
      'pull_from_review',
    ])
  })

  test('a freeze is said before anything is asked', () => {
    const freeze = { reason: 'sale weekend' }
    expect(heldBack('raise', freeze)).toBe('Releases are frozen: sale weekend')
    expect(heldBack('halt', freeze)).toBeUndefined()
    expect(heldBack('raise', undefined)).toBeUndefined()
  })
})

describe('how far a rollout goes', () => {
  test('the choices are the steps ahead and everyone', () => {
    expect(sharesAhead(release({}))).toEqual([0.5, 1])
    expect(sharesAhead(release({ policy: {} }))).toEqual([1])
  })

  test('it only moves up, and not past everyone', () => {
    expect(rolloutError(5, 0.05)).toBe('Enter more than the current 5%')
    expect(rolloutError(120, 0.05)).toBe('Enter 100% or less')
    expect(rolloutError(20, 0.05)).toBeUndefined()
  })

  test('it says what follows, and that everyone is for good', () => {
    expect(afterRaise(release({}), 0.5)).toBe(
      'Oore then raises it to 100% in 24h.',
    )
    expect(afterRaise(release({ auto_rollout: false }), 0.5)).toBe(
      'It stays at 50% until someone raises it.',
    )
    expect(afterRaise(release({}), 1)).toBe(
      'Everyone gets 2.4.0. You cannot halt it here.',
    )
  })
})

describe('what is asked before it is done', () => {
  const asks = (over, action) => {
    const { consequence } = questionOf(release(over), action)
    expect(consequence).toStartWith('Google Play · Production. ')
    return consequence.slice('Google Play · Production. '.length)
  }

  test('halt says who keeps it and how it is doing', () => {
    expect(
      asks({ crash_rate: 0.004, crash_rate_threshold: 0.02 }, 'halt'),
    ).toBe(
      'It is open to 20% of users. People who have it keep it. Nobody new gets it. Crash rate 0.4%, limit 2%.',
    )
    expect(asks({}, 'halt')).toEndWith('No crash data yet.')
  })

  test('a pause does not stop Google Play from handing it out', () => {
    expect(asks({}, 'pause')).toBe(
      'It stays open to 20% of users. Halt stops new installs.',
    )
  })

  test('resume promises a next step only where Oore takes it', () => {
    expect(asks({ state: 'paused' }, 'resume')).toBe(
      'It goes on at 20%, then 50% in 24h.',
    )
    expect(asks({ state: 'paused', auto_rollout: false }, 'resume')).toBe(
      'It goes on at 20%.',
    )
    expect(
      asks(
        { state: 'halted', crash_rate: 0.02, crash_rate_threshold: 0.02 },
        'resume',
      ),
    ).toEndWith('Oore halts it again if crashes stay at 2% or more.')
    expect(asks({ state: 'paused', rollout_fraction: 0 }, 'resume')).toBe(
      '5% of users can get 2.4.0.',
    )
  })

  test('a schedule without a crash limit says so', () => {
    expect(asks({ auto_rollout: false }, 'attach_schedule')).toBe(
      'Oore raises it to 50% in 24h. No crash limit is set.',
    )
  })

  test('the line at the foot names the thing', () => {
    expect(doneSays(release({}), 'halt')).toBe('FlutterShop 2.4.0 halted')
    expect(doneSays(release({}), 'raise', 0.5)).toBe(
      'FlutterShop 2.4.0 is going to 50%',
    )
    const draft = release({ state: 'paused', rollout_fraction: 0 })
    expect(doneSays(draft, 'resume')).toBe('FlutterShop 2.4.0 started')
  })

  test('the command bar and a refusal name the act with its release', () => {
    const rolling = release({ allowed_actions: ['raise', 'halt'] })
    expect(nameAct(rolling, 'raise')).toBe('Raise FlutterShop 2.4.0 to 50%')
    expect(nameAct(release({ rollout_fraction: 0.5 }), 'raise')).toBe(
      'Release FlutterShop 2.4.0 to everyone',
    )
    expect(nameAct(rolling, 'halt')).toBe('Halt FlutterShop 2.4.0')
    expect(failedSays(rolling, 'halt')).toBe('Could not halt FlutterShop 2.4.0')
  })
})
