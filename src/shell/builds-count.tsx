// How many builds run now, on the Builds link. It asks the question Home
// asks, so it loads after the first paint, on its own.
import { answer } from '../data/answer'
import { BESIDE } from '../data/as-of'
import { inProgress } from '../data/builds'
import { homeQueries } from '../data/use-needs'

export default function BuildsCount() {
  const home = homeQueries(false, BESIDE)
  const running = () =>
    inProgress(answer(home.builds)?.builds ?? []).filter(
      (build) => build.status === 'running' || build.status === 'assigned',
    ).length
  return <span class="n">{running() || ''}</span>
}
