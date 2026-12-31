// Who has a version and how it does for them, on a release and on a build.
import type { Release, StoreVersionUse, VersionUse } from '@oore/client/models'
import { createMemo, For, Show } from 'solid-js'
import { answer, known } from '../data/answer'
import { versionsDrawing } from '../data/app-health'
import { phoneName } from '../data/health'
import {
  installedStat,
  installsAsUse,
  installsLine,
  installsOfRelease,
  installStats,
} from '../data/store-installs'
import { links } from '../data/links'
import { crashesOf } from '../data/crash'
import { useErrorKinds } from '../data/use-error-kinds'
import { useVersionCrashes } from '../data/use-crash'
import { useVersionUse } from '../data/use-version-use'
import { useVitals } from '../data/use-vitals'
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
import { Filters, Graph, Row, Section, Stats } from '../kit'
import { useFolded } from './reactive-hooks'

/** As many as are read at a glance. */
const FIRST = 5

/** The answer, once it is there: no page waits for it. */
function useKnown(projectId: () => string) {
  const asked = useVersionUse(projectId)
  return () => (asked.isSuccess ? (answer(asked) ?? undefined) : undefined)
}

/** What Google Play's reports say of a release; no page waits for it. */
function useInstalls() {
  const vitals = useVitals()
  return (release: Release) =>
    installsOfRelease(
      vitals.isSuccess ? (answer(vitals)?.apps ?? []) : [],
      release,
    )
}

function Spread(props: {
  store: StoreVersionUse
  own: VersionUse
  aside: string
}) {
  const drawing = createMemo(() => versionsDrawing([props.store], props.own))
  return (
    <Show when={drawing()}>
      {(drawn) => (
        <Section title="Adoption by version" aside={props.aside}>
          <Graph {...drawn()} />
        </Section>
      )}
    </Show>
  )
}

/** What goes wrong in this version, with what is new in it said so. */
function VersionCrashList(props: { release: Release; of: VersionUse }) {
  const of = () => ({
    projectId: props.release.project_id,
    store: props.release.store,
  })
  const version = () => buildKey(props.of)
  const listed = useVersionCrashes(of, version)
  const caught = useVersionCrashes(of, version, true)
  const all = createMemo(() => [
    ...crashesOf(props.of, known(listed)?.crashes ?? undefined),
    // An older daemon answers with the crashes again.
    ...crashesOf({}, known(caught)?.crashes ?? []).filter(
      ({ kind }) => kind === 'non_fatal',
    ),
  ])
  const kinds = useErrorKinds(() => props.release.project_id, all)
  const { shown, rest } = useFolded(kinds.shown, (errors) =>
    errors.slice(0, FIRST),
  )
  const what = () =>
    all().some(({ kind }) => kind === 'non_fatal') ? 'Errors' : 'Crashes'
  return (
    <Show when={all().length > 0}>
      <Section
        title={`${what()} in ${props.of.version_name}`}
        count={kinds.shown().length}
        aside="Crashlytics, 7 days"
        views={
          <Show when={kinds.choices().length > 1}>
            <Filters
              label="Kinds of errors"
              values={kinds.values()}
              onFlip={kinds.flip}
              options={kinds.choices()}
            />
          </Show>
        }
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
  const installs = useInstalls()
  const installed = createMemo(() => installs(props.release))
  /** The reports drawn like Crashlytics, where that has no such version. */
  const reported = createMemo(() => {
    const known = found() ? undefined : installed()
    const store = known && installsAsUse(known.app)
    const own = store?.versions.find(
      ({ build }) => build === String(props.release.version_code),
    )
    return known && store && own
      ? { ...known, store, own, of: known.own }
      : undefined
  })
  const stats = (own: VersionUse) => {
    const known = installed()
    return [
      ...versionStats(own),
      ...(known ? [installedStat(known.installs, known.own)] : []),
    ]
  }
  return (
    <>
      <Show
        when={props.release.testflight_usage}
        fallback={
          <Show
            when={found()}
            fallback={
              <Show when={reported()}>
                {(use) => (
                  <>
                    <Stats of={installStats(use().installs, use().of)} />
                    <Spread
                      store={use().store}
                      own={use().own}
                      aside={installsLine(use().installs)}
                    />
                  </>
                )}
              </Show>
            }
          >
            {(use) => (
              <>
                <Stats of={stats(use().own)} />
                <Show when={latestShare(use().own)}>
                  <Spread
                    store={use().store}
                    own={use().own}
                    aside={readLine(use().store)}
                  />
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
  const installs = useInstalls()
  const rows = createMemo(() => {
    const seen = new Set<string>()
    return props.releases.flatMap((release) => {
      if (seen.has(release.store)) return []
      const usage = release.testflight_usage
      const own = ofRelease(app(), release)?.own
      const reported = own?.devices == null ? installs(release) : undefined
      const devices = own?.devices ?? reported?.own.devices
      const says = usage
        ? `${usage.installs} of ${usage.invites} testers`
        : devices != null && devicesText(devices)
      if (!says) return []
      seen.add(release.store)
      const rate = own?.crash_free
      return [
        {
          release,
          says,
          under: usage
            ? 'TestFlight'
            : reported
              ? `Installed, ${installsLine(reported.installs)}`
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
