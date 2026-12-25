import { describe, expect, test } from 'bun:test'
import {
  crashLine,
  destination,
  historyTitle,
  inStores,
  liveReleases,
  historyReason,
  isStopped,
  moveLine,
  releaseDial,
  tileNote,
  movingReleases,
  nextStep,
  phasedFacts,
  releaseLine,
  releaseSays,
  releaseState,
  replacedBy,
  schedule,
  standings,
  standsSince,
  stateLabel,
  stopsOf,
  storeSaid,
  trackTitle,
  versionLabel,
  whoseMove,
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
    expect(destination(release({}))).toBe('Google Play · Production')
    expect(destination({ store: 'app_store', track: 'Beta' })).toBe(
      'TestFlight · Beta',
    )
    expect(destination({ store: 'app_store', track: 'app_store' })).toBe(
      'App Store',
    )
  })

  test('a phased release says its day, its share and why it is not early', () => {
    const phased = release({
      store: 'app_store',
      track: 'app_store',
      rollout_fraction: 0.1,
      phased_release: { state: 'active', day: 4, percent: 10, read_at: NOW },
    })
    expect(nextStep(phased, NOW)).toBe('Day 4 of 7, raised daily')
    expect(nextStep({ ...phased, state: 'paused' }, NOW)).toBe(
      'Held on day 4 of 7 at 10% until resumed',
    )
    expect(phasedFacts(phased)).toEqual([
      { label: 'Phased release', value: 'Day 4 of 7 · 10%' },
    ])
    expect(phasedFacts(release({}))).toEqual([])
    const facts = phasedFacts({
      ...phased,
      policy: {
        phased_release_policy: {
          min_day: 5,
          max_hang_rate: 2,
          max_launch_time_ms: 800,
        },
      },
      phased_release: {
        ...phased.phased_release,
        policy_note: 'on day 4; the policy waits until day 5',
      },
    })
    expect(facts.map((fact) => fact.value)).toEqual([
      'Day 4 of 7 · 10%',
      'From day 5 · hangs up to 2 s/hr · launch up to 800 ms',
      'On day 4; the policy waits until day 5',
    ])
  })

  test('the next step of a rollout names the share and when', () => {
    expect(
      nextStep(release({ next_fraction: 0.2, next_step_at: NOW + 7200 }), NOW),
    ).toBe('20% in 2h')
    expect(nextStep(release({ auto_rollout: false }), NOW)).toBe(
      'Raise it when ready',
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
          updated_at: NOW - 6 * 3600,
          typical_review_seconds: 86_400,
        }),
        NOW,
      ),
    ).toBe('With Apple 6h, usually 1d')
  })

  test('a store refusal is what the row says and how it is drawn', () => {
    const refused = release({ store_error: 'Missing export compliance' })
    expect(stateLabel(refused)).toBe('Needs attention')
    expect(releaseState(refused)).toBe('bad')
    expect(nextStep(refused, NOW)).toBe('Fix the issue in Play Console')
    expect(releaseState(release({ awaiting_approval: true }))).toBe('need')
    expect(releaseState(release({ state: 'complete' }))).toBe('ok')
    expect(releaseState(release({}))).toBe('run')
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
  })

  test('the newest release leads each track, the App Store first', () => {
    const sorted = inStores(
      [
        release({ id: 'old', created_at: 1 }),
        release({ id: 'new', created_at: 2 }),
        release({
          id: 'ios',
          created_at: 1,
          store: 'app_store',
          track: 'Beta',
        }),
      ],
      0,
    )
    expect(sorted.map((one) => one.id)).toEqual(['ios', 'new'])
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
    // Oore's own notes on a healthy rollout are not the store refusing it.
    expect(
      storeSaid(release({ state_reason: 'scheduled rollout step' })),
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
    expect(rolling).toMatchObject({
      share: 0.2,
      bad: false,
      said: 'Rolling out',
    })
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
      title: '2.5.0 halted at 50%',
      meta: 'Open testing · crash rate 2.4%, limit 2%',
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
    ).toBe('Open testing · until someone resumes it')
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

describe('every state a release can be in', () => {
  const apple = (over) =>
    release({
      store: 'app_store',
      track: 'app_store',
      rollout_fraction: 0,
      created_at: NOW - 86_400,
      updated_at: NOW - 6 * 3600,
      ...over,
    })

  test('its way says where it stopped, and never a share nobody has', () => {
    const at = (r) =>
      stopsOf(r, NOW)
        .filter((stop) => stop.is === 'held' || stop.is === 'stop')
        .map(({ title, is, note }) => [title, is, note])
    expect(at(apple({ state: 'halted' }))).toEqual([
      ['Live', 'stop', 'Removed from sale'],
    ])
    expect(
      at(apple({ state: 'rejected', store_status: 'DEVELOPER_REJECTED' })),
    ).toEqual([['Reviewed', 'held', 'Pulled from review']])
    expect(at(release({ state: 'paused', rollout_fraction: 0 }))).toEqual([
      ['0%', 'held', 'Draft'],
    ])
    expect(at(release({ awaiting_approval: true }))).toEqual([
      ['5%', 'held', 'Waiting for approval'],
    ])
  })

  test('Apple files several things under one state; each has its name', () => {
    const said = (over) => [
      stateLabel(apple(over), NOW),
      nextStep(apple(over), NOW),
      whoseMove(apple(over)),
    ]
    expect(
      said({ state: 'approved', store_status: 'PENDING_DEVELOPER_RELEASE' }),
    ).toEqual(['Approved', 'Release it when ready', 'person'])
    expect(
      said({ state: 'approved', store_status: 'PENDING_APPLE_RELEASE' }),
    ).toEqual(['Scheduled', 'Apple releases it on its date', 'Apple'])
    expect(
      said({ state: 'rejected', store_status: 'DEVELOPER_REJECTED' }),
    ).toEqual(['Pulled from review', 'Submit it again when ready', 'person'])
    expect(said({ state: 'rejected', store_status: 'REJECTED' })).toEqual([
      'Rejected',
      'Answer in App Store Connect, or send a new build',
      'person',
    ])
    expect(said({ state: 'halted', rollout_fraction: 1 })[0]).toBe(
      'Removed from sale',
    )
    expect(
      said({ state: 'complete', state_reason: 'Superseded by a newer one' })[0],
    ).toBe('Replaced')
    expect(
      said({ state: 'complete', track: 'Beta', created_at: NOW - 91 * 86_400 }),
    ).toEqual(['Expired', 'Testers can no longer open it', undefined])
  })

  test('what was asked of Apple shows before Apple has answered', () => {
    const asked = apple({
      state: 'rejected',
      store_status: 'REJECTED',
      state_reason: 'Submitted the version for App Review again',
    })
    expect(nextStep(asked, NOW)).toBe(
      'Submitted again; Apple has not answered yet',
    )
    expect(whoseMove(asked)).toBe('Apple')
    expect(storeSaid(asked)).toEqual([])
  })

  test('whose move it is, and since when', () => {
    const rejected = apple({ state: 'rejected', store_status: 'REJECTED' })
    expect(moveLine({ ...rejected, allowed_actions: ['resubmit'] }, NOW)).toBe(
      'Rejected 6h ago. Answer in App Store Connect, or send a new build.',
    )
    const halted = release({ state: 'halted', updated_at: NOW - 6 * 3600 })
    expect(moveLine(halted, NOW)).toBe('Halted 6h ago. Nobody new gets it.')
    // Who may not approve it is not told to.
    const asked = { ...halted, state: 'rolling', awaiting_approval: true }
    expect(moveLine(asked, NOW)).toBe(
      'Asked 6h ago. Someone has to approve it.',
    )
    expect(standsSince(rejected, NOW)).toBe('6h ago')
    // The button beside it says where to go.
    expect(tileNote(rejected, NOW, false, true)).toBe('or a new build')
    expect(tileNote(apple({ state: 'blocked' }), NOW, false, true)).toBe('')
    expect(
      standsSince(
        release({ rollout_fraction: 0.2, updated_at: NOW - 15 * 3600 }),
        NOW,
      ),
    ).toBe('20% · 15h')
  })

  test('a held schedule is not given a time', () => {
    const rolling = release({ next_fraction: 0.5, next_step_at: NOW + 7200 })
    expect(nextStep(rolling, NOW, true)).toBe(
      '50% waits for the freeze to lift',
    )
    expect(
      nextStep(
        { ...rolling, state_reason: 'Rollout held: crash rate unavailable' },
        NOW,
      ),
    ).toBe('50% waits for a crash rate')
  })

  test('a rate at its limit is over it, as the daemon counts', () => {
    const halted = release({
      state: 'halted',
      crash_rate: 0.02,
      crash_rate_threshold: 0.02,
    })
    expect(releaseLine(halted, NOW)).toMatchObject({
      fact: 'crash rate 2%, limit 2%',
      bad: true,
      over: true,
    })
    // Resumed, only its rate is red.
    const resumed = { ...halted, state: 'rolling', health: 'breached' }
    expect(releaseLine(resumed, NOW)).toMatchObject({ bad: false, over: true })
    expect(releaseDial(resumed, NOW)).toBe('rollout')
    expect(isStopped(resumed)).toBe(false)
    expect(
      historyReason({
        reason: 'crash rate 2.40% reached the 2.00% threshold',
      }),
    ).toBe('crash rate 2.4%, limit 2%')
  })
})

describe('what stands on an app’s tracks', () => {
  const steps = [
    { id: 'e1', name: 'QA', store: 'google_play', track: 'closed' },
    { id: 'e2', name: 'Shops', store: 'google_play', track: 'production' },
  ]
  const at = (id, track, state, created_at, over) =>
    release({ id, track, state, created_at, project_id: 'p', ...over })
  const all = [
    at('new', 'production', 'rolling', 5),
    at('still', 'production', 'complete', 4),
    at('gone', 'production', 'complete', 3),
    at('other', 'internal', 'complete', 6),
    at('qa', 'closed', 'complete', 2, { environment_id: 'e1' }),
  ]

  test('the path orders them, and the live one stays under the new one', () => {
    const { play, earlier } = standings(all, steps)
    expect(play.map((row) => [row.release.id, row.place])).toEqual([
      ['qa', 'QA'],
      ['new', 'Shops'],
      ['still', 'Shops'],
      ['other', 'Internal testing'],
    ])
    expect(earlier.map((row) => row.release.id)).toEqual(['gone'])
  })

  test('without a path, the store’s own order', () => {
    expect(standings(all, []).play.map((row) => row.release.id)).toEqual([
      'other',
      'qa',
      'new',
      'still',
    ])
  })

  test('only a finished release takes the place of another', () => {
    expect(replacedBy(all[2], all)?.id).toBe('still')
    expect(replacedBy(all[1], all)).toBeUndefined()
  })
})
