import { describe, expect, test } from 'bun:test'
import {
  busiest,
  failingLine,
  flakyLine,
  healthFigures,
  isCut,
  periodLine,
  slowerLine,
  slowerSteps,
  worstLine,
} from './insights'

const totals = (finished, rate) => ({
  finished,
  success_rate: rate,
  succeeded: finished - 10,
  failed: 10,
  timed_out: 0,
  canceled: 2,
  expired: 0,
})
const insights = (over) => ({
  totals: totals(124, 0.914),
  previous_totals: totals(98, 0.88),
  duration: { p50_seconds: 420, p90_seconds: 900, samples: 124 },
  previous_duration: { p50_seconds: 480, p90_seconds: 900, samples: 98 },
  queue_wait: { p50_seconds: 35, p90_seconds: 180, samples: 124 },
  queue: { running: 3, waiting: 1 },
  ...over,
})

describe('insights in words', () => {
  test('the period beside the one before it', () => {
    expect(healthFigures(insights({}))).toEqual([
      {
        title: 'Success rate',
        value: '91%',
        note: '114 of 124 succeeded',
        turn: { is: 'ok', text: '+3 pts' },
      },
      {
        title: 'Finished',
        value: '124',
        note: '10 failed · 2 canceled',
        turn: { is: 'none', text: '+26' },
      },
      {
        title: 'Median build time',
        value: '7m 00s',
        note: '9 of 10 under 15m 00s',
        turn: { is: 'ok', text: '−1m 00s' },
      },
      { title: 'Median wait', value: '35s', note: '9 of 10 under 3m 00s' },
    ])
  })

  test('the line under the title is there before the builds are', () => {
    const now = new Date(2026, 11, 23, 12).getTime() / 1000
    const line = periodLine(insights({}), 7, now)
    expect(line).toStartWith('124 builds · 91% succeeded · 17 Dec')
    expect(line).toEndWith(periodLine(undefined, 7, now))
  })

  test('too few builds in either period are not compared', () => {
    const few = { ...totals(9, 0.5), succeeded: 5, failed: 4 }
    const samples = { p50_seconds: 480, p90_seconds: 900, samples: 9 }
    const turns = (over) =>
      healthFigures(insights(over)).map((figure) => figure.turn)
    const none = [undefined, undefined, undefined, undefined]
    expect(turns({ previous_totals: few, previous_duration: samples })).toEqual(
      none,
    )
    expect(turns({ totals: few, duration: samples })).toEqual(none)
  })

  test('a build that ran out of time counts as failed', () => {
    const [rate, finished] = healthFigures(
      insights({
        totals: {
          finished: 20,
          success_rate: 0.8,
          succeeded: 12,
          failed: 1,
          timed_out: 2,
          canceled: 4,
          expired: 1,
        },
      }),
    )
    expect(rate.note).toBe('12 of 15 succeeded')
    expect(finished.note).toBe('3 failed · 5 canceled')
  })

  test('trends say what happened, and only with enough builds', () => {
    expect(flakyLine({ occurrences: 1 })).toBe('Failed, then passed')
    expect(flakyLine({ occurrences: 3 })).toBe('Failed, then passed, 3 times')
    expect(slowerSteps([{ builds: 9 }, { builds: 10 }])).toEqual([
      { builds: 10 },
    ])
  })

  test('a list the daemon cut says so', () => {
    expect(isCut(Array.from({ length: 50 }))).toBe(true)
    expect(isCut(Array.from({ length: 49 }))).toBe(false)
    expect(worstLine(Array.from({ length: 5 }))).toBe('5 worst')
    expect(worstLine(Array.from({ length: 4 }))).toBeUndefined()
  })

  test('a number nothing was measured for is left out', () => {
    const quiet = insights({
      totals: totals(0, null),
      previous_totals: totals(0, null),
      duration: { samples: 0 },
      previous_duration: { samples: 0 },
      queue_wait: { samples: 0 },
    })
    expect(healthFigures(quiet).map((figure) => figure.title)).toEqual([
      'Finished',
    ])
  })

  test('apps, failing pipelines and slower steps', () => {
    expect(
      busiest([
        { project_id: 'a', totals: totals(3) },
        { project_id: 'b', totals: totals(9) },
      ]).map((app) => app.project_id),
    ).toEqual(['b', 'a'])
    expect(failingLine({ failures: 4, finished: 12, current_streak: 3 })).toBe(
      '4 of 12 failed · 3 in a row',
    )
    expect(failingLine({ failures: 1, finished: 12, current_streak: 0 })).toBe(
      '1 of 12 failed',
    )
    expect(slowerLine({ after_seconds: 130, before_seconds: 90 })).toBe(
      '2m 10s, was 1m 30s',
    )
  })
})
