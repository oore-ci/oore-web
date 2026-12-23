// The size report and the analyzer's findings of a build, for a page that
// shows at once and lets them join it.
import {
  getBuildAnalysisOptions,
  getBuildSizeReportOptions,
} from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { optional, when } from './cache'
import { client } from './client'

export function useBuildQuality(buildId: () => string, wanted: () => boolean) {
  const path = () => ({ build_id: buildId() })
  const sizes = useQuery(() =>
    when(
      optional(getBuildSizeReportOptions({ client: client(), path: path() })),
      wanted(),
    ),
  )
  const analysis = useQuery(() =>
    when(
      optional(getBuildAnalysisOptions({ client: client(), path: path() })),
      wanted(),
    ),
  )
  return {
    sizes: () => (sizes.isSuccess ? sizes.data : undefined),
    analysis: () => (analysis.isSuccess ? analysis.data : undefined),
  }
}
