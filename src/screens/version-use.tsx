// Who has a version and how it does for them, on a release and on a build.
import type { Release, StoreVersionUse, VersionUse } from '@oore/client/models'
import { createMemo, For, Show } from 'solid-js'
import { answer, known } from '../data/answer'
import { versionsDrawing } from '../data/app-health'
import { phoneName } from '../data/health'
import { links } from '../data/links'
import { crashesOf } from '../data/crash'
import { useVersionCrashes } from '../data/use-crash'
import { useVersionUse } from '../data/use-version-use'
import {
  buildKey,
  devicesText,
  latestShare,
  rateText,
  readLine,
  testerStats,
  ofRelease,
  versionStats,
} from '../data/version-use'
import { Graph, Row, Section, Stats } from '../kit'
import { useFolded } from './reactive-hooks'

/** As many as are read at a glance. */
const FIRST = 5

/** The answer, once it is there: no page waits for it. */
function useKnown(projectId: () => string) {
  const asked = useVersionUse(projectId)
  return () => (asked.isSuccess ? (answer(asked) ?? undefined) : undefined)
}

function Spread(props: { store: StoreVersionUse; own: VersionUse }) {
  const drawing = createMemo(() => versionsDrawing([props.store], props.own))
  return (
    <Show when={drawing()}>
      {(drawn) => (
        <Section title="Adoption by version" aside={readLine(props.store)}>
          <Graph {...drawn()} />
        </Section>
      )}
    </Show>
  )
}

/** What crashes in this version, with what is new in it said so. */
function VersionCrashList(props: { release: Release; of: VersionUse }) {
  const listed = useVersionCrashes(
    () => ({
      projectId: props.release.project_id,
      store: props.release.store,
    }),
    () => buildKey(props.of),
  )
  const crashes = createMemo(() =>
    crashesOf(props.of, known(listed)?.crashes ?? undefined),
  )
  const { shown, rest } = useFolded(crashes, (all) => all.slice(0, FIRST))
  return (
    <Show when={crashes().length > 0}>
      <Section
        title={`Crashes in ${props.of.version_name}`}
        count={crashes().length}
        aside="Crashlytics, 7 days"
        rest={rest()}
      >
        <For each={shown()} keyed={(crash) => crash.id}>
          {(crash) => (
            <Row
              title={crash().cause}
              meta={crash().place}
              href={links.crash(
                props.release.project_id,
                props.release.store,
                crash().id,
                buildKey(props.of),
              )}
              badge={crash().badge}
              end={{ text: crash().reach }}
            />
          )}
        </For>
      </Section>
    </Show>
  )
}

/** On a release: the three numbers, who has it, and what is new in it. */
export function ReleaseUse(props: { release: Release }) {
  const app = useKnown(() => props.release.project_id)
  const found = createMemo(() => ofRelease(app(), props.release))
  return (
    <>
      <Show
        when={props.release.testflight_usage}
        fallback={
          <Show when={found()}>
            {(use) => (
              <>
                <Stats of={versionStats(use().own)} />
                <Show when={latestShare(use().own)}>
                  <Spread store={use().store} own={use().own} />
                </Show>
              </>
            )}
          </Show>
        }
      >
        {(usage) => <Stats of={testerStats(usage())} />}
      </Show>
      <Show when={found()}>
        {(use) => <VersionCrashList release={props.release} of={use().own} />}
      </Show>
    </>
  )
}

/** Beside a build: where it is in use, one row a store. */
export function BuildUse(props: {
  projectId: string
  releases: ReadonlyArray<Release>
}) {
  const app = useKnown(() => props.projectId)
  const rows = createMemo(() => {
    const seen = new Set<string>()
    return props.releases.flatMap((release) => {
      if (seen.has(release.store)) return []
      const usage = release.testflight_usage
      const own = ofRelease(app(), release)?.own
      const says = usage
        ? `${usage.installs} of ${usage.invites} testers`
        : own?.devices != null && devicesText(own.devices)
      if (!says) return []
      seen.add(release.store)
      const rate = own?.crash_free
      return [
        {
          release,
          says,
          under: usage
            ? 'TestFlight'
            : rate != null && `${rateText(rate)} crash-free, 7 days`,
        },
      ]
    })
  })
  return (
    <Show when={rows().length > 0}>
      <Section title="Adoption">
        <For each={rows()} keyed={(row) => row.release.id}>
          {(row) => (
            <Row
              title={phoneName(row().release)}
              meta={row().under || undefined}
              href={links.release(row().release.id)}
              end={{ text: row().says }}
            />
          )}
        </For>
      </Section>
    </Show>
  )
}

/** The stores of an app whose versions Crashlytics counts. */
export function useCounted(
  projectId: () => string,
): () => Array<StoreVersionUse> {
  const app = useKnown(projectId)
  return () =>
    (app()?.stores ?? []).filter((store) => store.versions.length > 0)
}
