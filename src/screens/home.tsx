// Home: what needs someone, then what is being built and what is on its way
// to the stores, side by side.
import { createMemo, createSignal, For, lazy, onSettled, Show } from 'solid-js'
import { openRun } from '../data/find-open'
import { links } from '../data/links'
import { leading } from '../data/needs'
import { can, isTester } from '../data/permissions'
import { session } from '../data/session'
import { useAddsFromFolder } from '../data/use-add-app'
import { Columns, Page, Section, type Act } from '../kit'
import { AddApp } from './add-app'
import { useStoreCheck } from './app-health'
import { BuildRow } from './build-row'
import { FirstSteps } from './first-steps'
import { useGlance } from './glance'
import { NeedRows } from './need-rows'
import { ReadyApps } from './ready-apps'
import { useReleaseActs } from './release-acts'
import { ReleaseStage } from './release-stage'

/** Short enough that the builds are on the screen too. */
const NEEDS = 6
/** So few apps that each one's newest build has room here. */
const FEW = 3
const MOVING = 6
const FINISHED = 6
/** Four stand beside the builds; the rest would leave a hole there. */
const RELEASES = 4

// A tester has their own page: what to install, not what to fix.
const TesterHome = lazy(() => import('./tester-home'))

export default function Home() {
  return (
    <Show when={isTester(session().role)} fallback={<TeamHome />}>
      <TesterHome />
    </Show>
  )
}

function TeamHome() {
  const glance = useGlance()
  // What opens from here is nearly always a build.
  onSettled(() => void import('./build'))
  /** Until a build has passed, the page is about getting one to. */
  const starting = () => !glance.passed()
  const run = (): Act | undefined =>
    can(session().role, 'builds:write')
      ? { verb: 'Run build', icon: 'play', onAct: openRun }
      : undefined
  const [every, setEvery] = createSignal(false)
  const needs = () =>
    every() ? glance.needs() : leading(glance.needs(), NEEDS)
  const more = (): Act | undefined => {
    const left = glance.needs().length - needs().length
    return left > 0
      ? {
          verb: `${left} more`,
          onAct: () => {
            setEvery(true)
          },
        }
      : undefined
  }
  // Counted as the page opens: adding an app does not turn the page around.
  const few = createMemo((was?: boolean) => was ?? glance.apps() <= FEW)
  return (
    <Show when={glance.apps() > 0} fallback={<NewOore />}>
      <Page
        title="Home"
        meta={glance.line()}
        action={starting() ? undefined : run()}
      >
        <Show when={needs().length > 0}>
          <Section
            title="Needs attention"
            count={glance.count() || undefined}
            rest={more()}
          >
            <NeedRows needs={needs()} />
          </Section>
        </Show>
        <Show when={starting()}>
          <FirstSteps
            app={glance.projects()[0]}
            run={run()}
            build={glance.builds()[0]}
          />
        </Show>
        <Show when={few()}>
          <ReadyApps apps={glance.projects()} builds={glance.builds()} />
        </Show>
        <Columns sideFirst side={<Releases glance={glance} />}>
          <Builds glance={glance} />
        </Columns>
      </Page>
    </Show>
  )
}

type Glance = ReturnType<typeof useGlance>

function Builds(props: { glance: Glance }) {
  const all = { title: 'View all', href: links.builds() }
  const moving = () => props.glance.moving()
  return (
    <>
      <Show when={moving().length > 0}>
        <Section
          title="In progress"
          count={moving().length}
          all={moving().length > MOVING ? all : undefined}
        >
          <For each={moving().slice(0, MOVING)} keyed={(build) => build.id}>
            {(build) => <BuildRow build={build()} />}
          </For>
        </Section>
      </Show>
      <Show when={props.glance.finished().length > 0}>
        <Section title="Finished recently" all={all}>
          <For
            each={props.glance.finished().slice(0, FINISHED)}
            keyed={(build) => build.id}
          >
            {(build) => <BuildRow build={build()} />}
          </For>
        </Section>
      </Show>
    </>
  )
}

function Releases(props: { glance: Glance }) {
  const acts = useReleaseActs()
  const check = useStoreCheck(() => undefined)
  const all = () => props.glance.kept()
  const rest = (): Act | undefined =>
    all().length > RELEASES
      ? { verb: `${all().length - RELEASES} more`, href: links.releases() }
      : undefined
  return (
    <>
      <Show when={all().length > 0}>
        <Section
          title="Releases"
          count={all().length}
          action={props.glance.inStores() ? check() : undefined}
          rest={rest()}
        >
          <For each={all().slice(0, RELEASES)} keyed={(release) => release.id}>
            {(release) => <ReleaseStage release={release()} acts={acts} />}
          </For>
        </Section>
      </Show>
      <acts.Sheet />
    </>
  )
}

/** An Oore without apps: what it still needs, and the first one. */
function NewOore() {
  const [adding, setAdding] = createSignal(false)
  const folder = useAddsFromFolder()
  const firstApp = (): Act | undefined =>
    can(session().role, 'projects:write')
      ? {
          verb: 'Add app',
          icon: 'plus',
          onAct: () => {
            setAdding(true)
          },
        }
      : undefined
  return (
    <Page title="Home">
      <FirstSteps add={firstApp()} />
      <AddApp
        open={adding()}
        folder={folder()}
        onClose={() => setAdding(false)}
      />
    </Page>
  )
}
