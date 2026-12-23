import { describe, expect, test } from 'bun:test'
import { busiest, failingLine, healthFigures, slowerLine } from './insights'

const totals = (finished, rate) => ({
  finished,
  success_rate: rate,
  succeeded: finished - 10,
  failed: 10,
  canceled: 2,
})
const insights = (over) => ({
  totals: totals(124, 0.914),
  previous_totals: totals(98, 0.88),
  duration: { p50_seconds: 420, p90_seconds: 900, samples: 124 },
  previous_duration: { p50_seconds: 480, p90_seconds: 900, samples: 98 },
  queue_wait: { p50_seconds: 35, samples: 124 },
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
      { title: 'Median wait', value: '35s', note: '3 running · 1 waiting' },
    ])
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
