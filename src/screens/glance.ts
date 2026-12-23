// What is going on in the whole of an Oore, for Home and the wall.
import { createMemo } from 'solid-js'
import { answer } from '../data/answer'
import { inProgress, isGoing, workload } from '../data/builds'
import { movingReleases } from '../data/releases'
import { homeQueries, useEveryRelease, useNeeds } from '../data/use-needs'

const endOf = (build: { finished_at?: number | null; updated_at: number }) =>
  build.finished_at ?? build.updated_at

export function useGlance() {
  const home = homeQueries()
  const needs = useNeeds(home)
  const listed = useEveryRelease()
  const builds = createMemo(() => home.builds.data?.builds ?? [])
  const moving = createMemo(() => inProgress(builds()))
  const releases = createMemo(() =>
    movingReleases(listed.isSuccess ? (answer(listed)?.releases ?? []) : []),
  )
  const finished = createMemo(() =>
    builds()
      .filter((build) => !isGoing(build))
      .toSorted((a, b) => endOf(b) - endOf(a)),
  )
  return {
    needs,
    moving,
    releases,
    finished,
    line: () =>
      workload(
        answer(home.insights)?.queue,
        answer(home.runners, home.seesRunners()),
        releases().filter((release) => release.state === 'rolling').length,
      ),
    apps: () => home.projects.data?.total ?? 0,
  }
}
