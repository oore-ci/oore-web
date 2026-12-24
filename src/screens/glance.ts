// What is going on in the whole of an Oore, for Home and the wall.
import { createMemo } from 'solid-js'
import { answer } from '../data/answer'
import { inProgress, isGoing, workload } from '../data/builds'
import { holdStill } from '../data/hand'
import { counted } from '../data/needs'
import { isStopped, movingReleases } from '../data/releases'
import { keepPlaces } from '../data/steady'
import {
  homeQueries,
  useEveryRelease,
  useNeedList,
  useWaiting,
} from '../data/use-needs'
import { useVitals } from '../data/use-vitals'

const endOf = (build: { finished_at?: number | null; updated_at: number }) =>
  build.finished_at ?? build.updated_at
const idOf = (item: { id: string }) => item.id

export function useGlance() {
  const home = homeQueries()
  const needs = holdStill(useNeedList(home), (need) => need.key)
  const listed = useEveryRelease()
  const vitals = useVitals()
  const waiting = useWaiting()
  const builds = createMemo(() => home.builds.data?.builds ?? [])
  const moving = holdStill(() => inProgress(builds()), idOf, builds)
  const known = createMemo(() => answer(listed)?.releases ?? [])
  const sorted = createMemo(() => movingReleases(known()))
  const releases = holdStill(sorted, idOf, known)
  // A release that was just resumed or raised is still where the hand is.
  const kept = createMemo((shown?: ReturnType<typeof releases>) =>
    shown ? keepPlaces(shown, releases(), idOf, isStopped) : releases(),
  )
  const finished = holdStill(
    () =>
      builds()
        .filter((build) => !isGoing(build))
        .toSorted((a, b) => endOf(b) - endOf(a)),
    idOf,
    builds,
  )
  return {
    needs,
    count: () => counted(needs()),
    /** Some answer is missing, so nothing here may say that all is well. */
    unknown: () => needs().some((need) => need.again),
    builds,
    moving,
    /** The most urgent first. */
    releases,
    /** The same, each where it was first seen. */
    kept,
    finished,
    /** Whether any app is in a store, as far as is known. */
    inStores: () => known().length + (answer(vitals)?.apps.length ?? 0) > 0,
    line: () =>
      workload(
        answer(home.insights)?.queue,
        answer(home.runners, home.seesRunners()),
        sorted().filter((release) => release.state === 'rolling').length,
        answer(waiting)?.total,
      ),
    apps: () => home.projects.data?.total ?? 0,
    projects: () => home.projects.data?.projects ?? [],
    /** Runs are listed newest first, fifty at a time. */
    passed: () =>
      builds().some((build) => build.status === 'succeeded') ||
      (home.builds.data?.total ?? 0) > builds().length,
  }
}
