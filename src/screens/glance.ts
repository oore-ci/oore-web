// What is going on in the whole of an Oore, for the inbox and the wall.
import { listBuildsOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo } from 'solid-js'
import { answer } from '../data/answer'
import { inProgress, isGoing, workload } from '../data/builds'
import { scoped, when } from '../data/cache'
import { client } from '../data/client'
import { movingReleases } from '../data/releases'
import { nowSeconds } from '../data/time'
import { homeQueries, useEveryRelease, useNeeds } from '../data/use-needs'

const MOST = 50
const DAY = 86_400

const midnight = (now: number) =>
  new Date(now * 1000).setHours(0, 0, 0, 0) / 1000

export function useGlance(mine: () => boolean) {
  const home = homeQueries()
  const needs = useNeeds(home)
  const listed = useEveryRelease()
  const own = useQuery(() =>
    when(
      scoped(
        listBuildsOptions({
          client: client(),
          query: { limit: MOST, mine: true },
        }),
      ),
      mine(),
    ),
  )
  const known = createMemo(() => home.builds.data?.builds ?? [])
  const builds = createMemo(() => (mine() ? (own.data?.builds ?? []) : known()))
  /** What stands under "Needs you" is not said twice. */
  const said = createMemo(() => new Set(needs().map((need) => need.href)))
  const moving = createMemo(() =>
    inProgress(builds()).filter((build) => build.approval?.state !== 'pending'),
  )
  const releases = createMemo(() =>
    movingReleases(listed.isSuccess ? (answer(listed)?.releases ?? []) : []),
  )
  const under = createMemo(() =>
    releases().filter((each) => !said().has(`/releases/${each.id}`)),
  )
  const today = createMemo(() => midnight(nowSeconds()))
  const ended = createMemo(() =>
    builds()
      .filter((build) => !isGoing(build) && !said().has(`/builds/${build.id}`))
      .toSorted((a, b) => endOf(b) - endOf(a)),
  )
  const between = (from: number, to: number) =>
    ended().filter((build) => endOf(build) >= from && endOf(build) < to)
  return {
    /** Builds and releases are both here, so the first row stays first. */
    settled: () => !listed.isPending && !home.builds.isPending,
    needs,
    moving,
    releases,
    under,
    known,
    today: () => between(today(), Number.POSITIVE_INFINITY),
    yesterday: () => between(today() - DAY, today()),
    line: () =>
      workload(
        answer(home.insights)?.queue,
        answer(home.runners, home.seesRunners()),
        releases().filter((release) => release.state === 'rolling').length,
      ),
    apps: () => home.projects.data?.total ?? 0,
  }
}

const endOf = (build: { finished_at?: number | null; updated_at: number }) =>
  build.finished_at ?? build.updated_at
