// Home: the title says how much is stuck on you; the board says what is
// building; then what needs you, what is in the stores, and what is new.
import { createMemo, createSignal, For, lazy, Show } from 'solid-js'
import { answer } from '../data/answer'
import { inProgress, workload } from '../data/builds'
import { links } from '../data/links'
import { look } from '../data/look'
import { can, isTester } from '../data/permissions'
import { movingReleases } from '../data/releases'
import { session } from '../data/session'
import { useAddsFromFolder } from '../data/use-add-app'
import { useDay } from '../data/use-day'
import { homeQueries, useEveryRelease, useNeeds } from '../data/use-needs'
import { Page, Section, type Act } from '../kit'
import { AddApp } from './add-app'
import { FirstSteps } from './first-steps'
import { Latest } from './latest'
import { NeedsSection } from './needs-section'
import { NowBoard } from './now-board'
import { ReleaseRow } from './release-row'

/** What Home shows of a list before it sends you to the whole of it. */
const NEEDS = 5
const RELEASES = 5
const LATEST = 6

// A tester has their own Home: what to install, not what to fix.
const TesterHome = lazy(() => import('./tester-home'))
// Only an Oore with one app lists its pipelines here.
const HomePipelines = lazy(() => import('./home-pipelines'))

export default function Home() {
  return (
    <Show when={isTester(session().role)} fallback={<TeamHome />}>
      <TesterHome />
    </Show>
  )
}

/** Everything Home and the office wall say. */
export function useGlance() {
  const home = homeQueries()
  const needs = useNeeds(home)
  const listed = useEveryRelease()
  const day = useDay()
  const builds = createMemo(() => home.builds.data?.builds ?? [])
  /** A build that waits for a person is under "Needs you" already. */
  const moving = createMemo(() =>
    inProgress(builds()).filter((build) => build.approval?.state !== 'pending'),
  )
  const releases = createMemo(() =>
    // "Needs you" waits for the same answer, so it is here when Home is.
    movingReleases(listed.isSuccess ? (answer(listed)?.releases ?? []) : []),
  )
  const line = () =>
    workload(
      answer(home.insights)?.queue,
      answer(home.runners, home.seesRunners()),
      releases().filter((release) => release.state === 'rolling').length,
    )
  /** What a build usually takes is read from every build Home knows. */
  const known = createMemo(() => [...builds(), ...day.builds()])
  const apps = () => home.projects.data?.total ?? 0
  /** The app, where there is only one. */
  const only = () => (apps() === 1 ? home.projects.data?.projects[0] : undefined)
  return { needs, day, builds, moving, releases, line, known, apps, only }
}

/** The title: how much is stuck on you. */
export const needsLine = (count: number): string =>
  count === 0 ? 'Nothing needs you' : `${count} ${count === 1 ? 'needs' : 'need'} you`

function TeamHome() {
  const glance = useGlance()
  // A new Oore has no apps: the first one is added from here.
  const [adding, setAdding] = createSignal(false)
  const folder = useAddsFromFolder()
  const firstApp = (): Act | undefined =>
    can(session().role, 'projects:write')
      ? {
          verb: 'Add app',
          onAct: () => {
            setAdding(true)
          },
        }
      : undefined

  const some = () => glance.apps() > 0
  /** Nothing else stands on the left: the stores move over. */
  const alone = () =>
    some() && glance.needs().length === 0 && glance.only() === undefined
  const Stores = () => (
    <Show when={look().stores && glance.releases().length > 0}>
      <Section
        title="In the stores"
        count={glance.releases().length}
        all={{ title: 'All releases', href: links.releases() }}
      >
        <For
          each={glance.releases().slice(0, RELEASES)}
          keyed={(release) => release.id}
        >
          {(release) => <ReleaseRow release={release()} by="app" />}
        </For>
      </Section>
    </Show>
  )
  return (
    <Page
      title={some() ? needsLine(glance.needs().length) : 'New here'}
      name="Home"
      cover={glance.only()}
      meta={glance.line()}
      even
      board={
        <Show when={some()}>
          <NowBoard
            builds={glance.moving()}
            known={glance.known()}
            day={glance.day}
          />
        </Show>
      }
      side={
        <Show when={some()}>
          <Show when={!alone()}>
            <Stores />
          </Show>
          <Show when={look().latest && glance.builds().length > 0}>
            <Latest builds={glance.builds().slice(0, LATEST)} />
          </Show>
        </Show>
      }
    >
      <NeedsSection needs={glance.needs()} most={NEEDS} />
      <Show when={glance.only()}>
        {(app) => <HomePipelines app={app()} builds={glance.known()} />}
      </Show>
      <Show when={alone()}>
        <Stores />
      </Show>
      <Show when={!some()}>
        <FirstSteps add={firstApp()} />
      </Show>
      <AddApp
        open={adding()}
        folder={folder()}
        onClose={() => setAdding(false)}
      />
    </Page>
  )
}
