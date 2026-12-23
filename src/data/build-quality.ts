// How a build compares with the newest one of the branch it goes to: how
// much bigger its files got, and what the analyzer found.
import type {
  AnalyzerCounts,
  AnalyzerDiagnostic,
  BuildAnalysisResponse,
  BuildSizeReport,
} from '@oore/client/models'
import type { StateName } from '../kit'
import { fileSize } from './files'

/** Under this a file did not really change. */
const NOISE = 10 * 1024

/** "1.4 MB more than #140". Nothing when it stayed as it was. */
export function sizeChange(
  report: BuildSizeReport | null | undefined,
  fileId: string,
): string | undefined {
  const base = report?.baseline
  const delta = report?.artifacts.find(
    (each) => each.artifact_id === fileId,
  )?.delta_bytes
  if (!base || delta == null || Math.abs(delta) < NOISE) return undefined
  return `${fileSize(Math.abs(delta))} ${delta > 0 ? 'more' : 'less'} than #${base.build_number}`
}

const counted = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`

/** "3 warnings, 9 hints". */
function countsLine(counts: AnalyzerCounts): string {
  return [
    counts.errors > 0 && counted(counts.errors, 'error'),
    counts.warnings > 0 && counted(counts.warnings, 'warning'),
    counts.infos > 0 && counted(counts.infos, 'hint'),
  ]
    .filter(Boolean)
    .join(', ')
}

/** The worst of what was found, for a tab: "1 error". */
export function worstOf(
  counts: AnalyzerCounts | null | undefined,
): string | undefined {
  return counts ? countsLine(counts).split(', ')[0] || undefined : undefined
}

/** "3 warnings, 9 hints, 2 more than #140". */
export function analysisLine(
  found: BuildAnalysisResponse | null | undefined,
): string | undefined {
  const { analysis, baseline } = found ?? {}
  if (!analysis) return undefined
  const line = countsLine(analysis.counts) || 'Nothing found'
  if (!baseline) return line
  const sum = (counts: AnalyzerCounts) =>
    counts.errors + counts.warnings + counts.infos
  const more = sum(analysis.counts) - sum(baseline.counts)
  if (more === 0) return line
  return `${line}, ${Math.abs(more)} ${more > 0 ? 'more' : 'fewer'} than #${baseline.build_number}`
}

export const severityState = (found: AnalyzerDiagnostic): StateName =>
  found.severity === 'error'
    ? 'bad'
    : found.severity === 'warning'
      ? 'need'
      : 'none'
