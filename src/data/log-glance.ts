// What a build's page needs of its log while nobody reads it: where each step
// starts and ends, and for a build that stopped the lines of that step. It is
// a small part of a log that can be ten thousand lines.
import type { OoreClient } from '@oore/client/client'
import type { BuildLogChunk, StepResult } from '@oore/client/models'
import { getBuildLogs } from '@oore/client/operations'
import { isMarker, lastFailed, MARKER, readLog } from './steps'

/** The most lines the daemon sends at once. */
export const PAGE = 5000

interface Asking {
  signal: AbortSignal
  fetch?: typeof fetch
}

const MARK = MARKER.trim()

/** The markers of every step, or nothing from a daemon that cannot search. */
export async function readMarkers(
  api: OoreClient,
  buildId: string,
  asking: Asking,
): Promise<Array<BuildLogChunk> | undefined> {
  const { logs } = await getBuildLogs({
    client: api,
    path: { build_id: buildId },
    query: { search: MARK, limit: PAGE },
    ...asking,
  })
  // An older daemon does not read the question, and sends any line.
  return logs.every((line) => line.content.includes(MARK))
    ? logs.filter((line) => isMarker(line.content))
    : undefined
}

/** Every line of one step, with the markers around them. */
async function stepLines(
  api: OoreClient,
  buildId: string,
  step: string,
  asking: Asking,
): Promise<Array<BuildLogChunk>> {
  const lines: Array<BuildLogChunk> = []
  for (;;) {
    const { logs } = await getBuildLogs({
      client: api,
      path: { build_id: buildId },
      query: { step, limit: PAGE, after_sequence: lines.at(-1)?.sequence },
      ...asking,
    })
    lines.push(...logs)
    if (logs.length < PAGE) return lines
  }
}

/**
 * The markers of a build that stopped and the lines of the step it stopped
 * at, or `null` where those do not say why: then the whole log has to.
 */
export async function readStop(
  api: OoreClient,
  buildId: string,
  results: ReadonlyArray<StepResult>,
  asking: Asking,
): Promise<Array<BuildLogChunk> | null> {
  const at = lastFailed(readLog([], results).steps)?.name
  if (!at) return null
  const markers = await readMarkers(api, buildId, asking)
  if (!markers?.length) return null
  const own = await stepLines(api, buildId, at, asking)
  const lines = [
    ...new Map(
      [...markers, ...own].map((line) => [line.sequence, line]),
    ).values(),
  ].toSorted((a, b) => a.sequence - b.sequence)
  // One that wrote nothing is explained by what came before it.
  return lastFailed(readLog(lines, results).steps)?.lines.length ? lines : null
}
