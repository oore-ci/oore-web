// Home: one glance says what is stuck on you, what is moving, and what is
// on its way through the stores.
import type { Build } from '@oore/client/models'
import { createMemo, createSignal, For, lazy, Show } from 'solid-js'
import { answer } from '../data/answer'
import {
  buildState,
  buildTitle,
  homeLine,
  inProgress,
  progress,
} from '../data/builds'
import { links } from '../data/links'
import { pace, typicalRun } from '../data/pace'
import { can, isTester } from '../data/permissions'
import { movingReleases } from '../data/releases'
import { session } from '../data/session'
import { nowSeconds } from '../data/time'
import { useAddsFromFolder } from '../data/use-add-app'
import { useDay } from '../data/use-day'
import { homeQueries, useEveryRelease, useNeeds } from '../data/use-needs'
import { Empty, Page, Row, Section, Strip, type Act } from '../kit'
import { AddApp } from './add-app'
import { BuildRow } from './build-row'
import { MovingReleases } from './moving-releases'
import { NeedsSection } from './needs-section'

/** What Home shows of a list before it sends you to the whole of it. */
const NEEDS = 4
const MOVING = 3
const RELEASES = 5
const LATEST = 5

// A tester has their own Home: what to install, not what to fix.
const TesterHome = lazy(() => import('./tester-home'))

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
    homeLine(
      answer(home.insights)?.queue,
      answer(home.runners, home.seesRunners()),
      releases().filter((release) => release.state === 'rolling').length,
    )
  /** What a build usually takes is read from every build Home knows. */
  const known = createMemo(() => [...builds(), ...day.builds()])
  const apps = () => home.projects.data?.total ?? 0
  return { needs, day, builds, moving, releases, line, known, apps }
}

export function MovingBuilds(props: {
  builds: Array<Build>
  known: Array<Build>
}) {
  return (
    <For each={props.builds} keyed={(build) => build.id}>
      {(build) => {
        const typical = createMemo(() => typicalRun(build(), props.known))
        return (
          <Row
            state={buildState(build().status)}
            title={build().context?.project_name ?? 'App'}
            meta={[
              buildTitle(build()),
              build().commit_author ?? build().trigger_actor ?? build().branch,
            ]
              .filter(Boolean)
              .join(' · ')}
            href={links.build(build().id)}
          >
            {pace(build(), typical(), nowSeconds())?.text ??
              progress(build(), nowSeconds())}
          </Row>
        )
      }}
    </For>
  )
}

function TeamHome() {
  const glance = useGlance()
  const quiet = () =>
    glance.needs().length +
      glance.moving().length +
      glance.releases().length ===
    0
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

  return (
    <Page
      title="Home"
      meta={glance.line()}
      strip={
        <Show when={glance.apps() > 0}>
          <Strip wide label={glance.day.line()} marks={glance.day.marks()} />
        </Show>
      }
    >
      <NeedsSection needs={glance.needs()} most={NEEDS} />
      <Show when={glance.moving().length > 0}>
        <Section
          title="In progress"
          count={glance.moving().length}
          all={{ title: 'All builds', href: links.builds() }}
        >
          <MovingBuilds
            builds={glance.moving().slice(0, MOVING)}
            known={glance.known()}
          />
        </Section>
      </Show>
      <Show when={glance.releases().length > 0}>
        <Section
          title="In the stores"
          count={glance.releases().length}
          all={{ title: 'All releases', href: links.releases() }}
        >
          <MovingReleases releases={glance.releases().slice(0, RELEASES)} />
        </Section>
      </Show>
      <Show when={quiet() && glance.builds().length > 0}>
        <Section
          title="Latest builds"
          all={{ title: 'All builds', href: links.builds() }}
        >
          <For
            each={glance.builds().slice(0, LATEST)}
            keyed={(build) => build.id}
          >
            {(build) => <BuildRow build={build()} />}
          </For>
        </Section>
      </Show>
      <Show when={glance.apps() === 0}>
        <Empty title="No apps yet" action={firstApp()} />
      </Show>
      <AddApp
        open={adding()}
        folder={folder()}
        onClose={() => setAdding(false)}
      />
    </Page>
  )
}
