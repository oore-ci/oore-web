import { expect, test } from 'bun:test'
import { analysisLine, sizeChange } from './build-quality'

const MB = 1024 * 1024

test('a file says how much it grew or shrank', () => {
  const report = (delta_bytes) => ({
    baseline: { build_number: 140 },
    artifacts: [{ artifact_id: 'a', delta_bytes }],
  })
  expect(sizeChange(report(2 * MB), 'a')).toBe('2.0 MB more than #140')
  expect(sizeChange(report(-2 * MB), 'a')).toBe('2.0 MB less than #140')
  expect(sizeChange(report(12), 'a')).toBeUndefined()
  expect(sizeChange(report(2 * MB), 'b')).toBeUndefined()
  expect(sizeChange({ artifacts: [] }, 'a')).toBeUndefined()
})

test('the analyzer is counted, and compared', () => {
  const analysis = { counts: { errors: 0, warnings: 3, infos: 1 } }
  const baseline = {
    build_number: 140,
    counts: { errors: 0, warnings: 1, infos: 1 },
  }
  expect(analysisLine({ analysis })).toBe('3 warnings, 1 hint')
  expect(analysisLine({ analysis, baseline })).toBe(
    '3 warnings, 1 hint, 2 more than #140',
  )
  expect(
    analysisLine({
      analysis: { counts: { errors: 0, warnings: 0, infos: 0 } },
    }),
  ).toBe('Nothing found')
  expect(analysisLine({ analysis: null })).toBeUndefined()
})
