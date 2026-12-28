import { describe, expect, test } from 'bun:test'
import {
  approvalLine,
  changedRules,
  limitsLine,
  ruleChanges,
  ruleEdit,
  ruleError,
  scheduleLine,
  schedulesOf,
  sizesLine,
  whenOf,
} from './pipeline-rules'

const INDIA = 330
const MB = 1024 * 1024
const pipeline = {
  approval: { required: false },
  concurrency: { cancel_previous: false },
  size_budget: { mode: 'warn', rules: [] },
  execution_config: { platforms: ['android'] },
  trigger_config: { branches: ['main'], events: ['push'] },
}

describe('a schedule in the time of the person who reads it', () => {
  test('a night in India is the evening before in UTC', () => {
    const night = { every: 'day', hour: '3', lines: '', branch: '' }
    expect(schedulesOf(night, INDIA)).toEqual([
      { cron: '30 21 * * *', branch: null },
    ])
    expect(schedulesOf({ ...night, every: 'week' }, INDIA)[0].cron).toBe(
      '30 21 * * 0',
    )
    expect(schedulesOf({ ...night, every: 'weekday' }, INDIA)[0].cron).toBe(
      '30 21 * * 0,1,2,3,4',
    )
  })

  test('what is saved opens as it was picked', () => {
    for (const every of ['day', 'weekday', 'week']) {
      for (const offset of [INDIA, 0, -480, 780]) {
        const picked = { every, hour: '3', lines: '', branch: 'main' }
        const back = whenOf(schedulesOf(picked, offset), offset)
        expect(back.every).toBe(every)
        expect(back.hour).toBe('3')
        expect(back.branch).toBe('main')
      }
    }
    expect(scheduleLine([{ cron: '30 21 * * *' }], INDIA)).toBe(
      'Every day at 03:00',
    )
    expect(scheduleLine([], INDIA)).toBeUndefined()
  })

  test('anything else is kept as cron', () => {
    const two = [{ cron: '@daily' }, { cron: '*/5 * * * *', branch: 'beta' }]
    const when = whenOf(two, INDIA)
    expect(when.every).toBe('cron')
    expect(when.lines).toBe('@daily\n*/5 * * * * beta')
    expect(schedulesOf(when, INDIA)).toEqual([
      { cron: '@daily', branch: null },
      { cron: '*/5 * * * *', branch: 'beta' },
    ])
    const wrong = { ...when, part: 'starts', lines: 'at night' }
    expect(ruleError(wrong, INDIA)[0]).toBe('lines')
  })
})

test('one part is sent, the rest stays', () => {
  const edit = ruleEdit(pipeline, 'sizes', 0)
  const sent = ruleChanges(
    pipeline,
    { ...edit, sizes: new Map([['aab', 60]]), fails: true },
    0,
  )
  expect(sent).toEqual({
    size_budget: {
      mode: 'fail',
      rules: [{ kind: 'aab', max_bytes: 60 * MB, max_increase_percent: null }],
    },
  })
  expect(sizesLine(sent.size_budget)).toBe(
    'Android bundle up to 60 MB, fails the build',
  )
  const starts = ruleChanges(
    pipeline,
    { ...ruleEdit(pipeline, 'starts', 0), tags: 'v*, beta-*' },
    0,
  )
  expect(starts.trigger_config.tags).toEqual(['v*', 'beta-*'])
  expect(starts.trigger_config.branches).toEqual(['main'])
})

test('size limits no field can show are kept and said', () => {
  const rules = [
    { kind: 'aab', max_bytes: 1.5 * MB, max_increase_percent: 0 },
    { kind: 'apk', max_bytes: null, max_increase_percent: 20 },
    { kind: 'ipa', max_increase_bytes: 2 * MB },
  ]
  const stored = { ...pipeline, size_budget: { mode: 'warn', rules } }
  const edit = ruleEdit(stored, 'sizes', 0)
  const sent = ruleChanges(stored, { ...edit, fails: true }, 0).size_budget
  expect(sent.mode).toBe('fail')
  for (const rule of rules)
    expect(sent.rules).toContainEqual(expect.objectContaining(rule))
  expect(sizesLine({ mode: 'warn', rules: [rules[2]] })).toBe(
    '2 MB bigger at most, warns',
  )
  expect(
    ruleChanges(stored, { ...edit, growth: 5 }, 0).size_budget.rules.map(
      (rule) => rule.max_increase_percent,
    ),
  ).toEqual([5, 5, 5])
})

test('the growth the page shows is also that of a kind without a rule', () => {
  const rules = [{ kind: 'aab', max_bytes: null, max_increase_percent: 20 }]
  const stored = { ...pipeline, size_budget: { mode: 'warn', rules } }
  const edit = ruleEdit(stored, 'sizes', 0)
  const sizes = new Map([['apk', 60]])
  expect(ruleChanges(stored, { ...edit, sizes }, 0).size_budget.rules).toEqual([
    { kind: 'aab', max_bytes: null, max_increase_percent: 20 },
    { kind: 'apk', max_bytes: 60 * MB, max_increase_percent: 20 },
  ])
})

test('rules in words, and nothing where there are none', () => {
  expect(approvalLine({ required: true })).toBe(
    'Every build waits for a maintainer',
  )
  expect(approvalLine({ required: true, events: ['tag_push'] })).toBe(
    'Tags wait for a maintainer',
  )
  expect(limitsLine({ cancel_previous: true, max_concurrent: 2 })).toBe(
    '2 builds at a time, a newer build cancels the older one of its branch',
  )
  expect(limitsLine({ cancel_previous: false })).toBeUndefined()
  expect(sizesLine({ mode: 'warn', rules: [] })).toBeUndefined()
})

test('a page of rules sends only the parts that changed', () => {
  const was = ruleEdit(pipeline, 'starts', INDIA)
  expect(changedRules(pipeline, was, was, INDIA)).toEqual({})
  const now = { ...was, sizes: new Map([['aab', 60]]), fails: true }
  expect(Object.keys(changedRules(pipeline, was, now, INDIA))).toEqual([
    'size_budget',
  ])
})
