// Who has a version and how it does for them, on a release, on a build and
// on an app's Health tab.
import type {
  Release,
  ReleaseStore,
  StoreVersionUse,
  StoreVersionVitals,
  VersionUse,
} from '@oore/client/models'
import { createMemo, For, Show } from 'solid-js'
import { answer } from '../data/answer'
import { versionLines } from '../data/health'
import { links } from '../data/links'
import { useVersionUse } from '../data/use-version-use'
import {
  buildKey,
  dayNames,
  devicesText,
  latestShare,
  rateText,
  readLine,
  shareText,
  testerStats,
  shareLines,
  storeOf,
  ofRelease,
  versionStats,
} from '../data/version-use'
import { Lines, Row, Section, Shares, Stats, Table } from '../kit'

const PHONES = { google_play: 'Android', app_store: 'iPhone' } satisfies Record<
  ReleaseStore,
  string
>

/** The answer, once it is there: no page waits for it. */
function useKnown(projectId: () => string) {
  const asked = useVersionUse(projectId)
  return () => (asked.isSuccess ? (answer(asked) ?? undefined) : undefined)
}

function Spread(props: {
  title: string
  store: StoreVersionUse
  own?: VersionUse
}) {
  const lines = createMemo(() => shareLines(props.store, props.own))
  return (
    <Show when={lines().length > 0}>
      <Section title={props.title} aside={readLine(props.store)}>
        <Shares
          label="Share of active devices"
          days={dayNames(props.store)}
          lines={lines()}
        />
      </Section>
    </Show>
  )
}

function NewIssues(props: { of: VersionUse }) {
  const issues = () => props.of.new_issues ?? []
  return (
    <Show when={issues().length > 0}>
      <Section
        title={`New in ${props.of.version_name}`}
        count={issues().length}
        aside="7 days"
      >
        <For each={issues()} keyed={(issue) => issue.id}>
          {(issue) => (
            <Row
              title={issue().subtitle || issue().title}
              meta={issue().subtitle ? issue().title : undefined}
              href={issue().url ?? undefined}
              badge={
                issue().regressed
                  ? { is: 'need', text: 'Came back' }
                  : {
                      is: 'bad',
                      text: issue().kind === 'anr' ? 'ANR' : 'Crash',
                    }
              }
              end={{ text: devicesText(issue().devices ?? 0) }}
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
                  <Spread
                    title="Which version devices have"
                    store={use().store}
                    own={use().own}
                  />
                </Show>
              </>
            )}
          </Show>
        }
      >
        {(usage) => <Stats of={testerStats(usage())} />}
      </Show>
      <Show when={found()}>{(use) => <NewIssues of={use().own} />}</Show>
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
      <Section title="In use">
        <For each={rows()} keyed={(row) => row.release.id}>
          {(row) => (
            <Row
              title={PHONES[row().release.store]}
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

function UseTable(props: {
  store: StoreVersionUse
  /** What Google Play says about each version: ANRs, which only it rates. */
  rated: ReadonlyArray<StoreVersionVitals>
}) {
  const anrs = createMemo(
    () =>
      new Map(
        versionLines(props.rated).map((line) => [String(line.code), line.anrs]),
      ),
  )
  const today = (version: VersionUse) => {
    const latest = latestShare(version)
    return latest ? shareText(latest.share) : 'Unknown'
  }
  return (
    <Table
      label="Versions"
      items={props.store.versions}
      id={buildKey}
      columns={[
        { title: 'Version', cell: (version) => buildKey(version) },
        { title: 'Today', fit: true, keep: true, cell: today },
        {
          title: 'Devices, 7 days',
          fit: true,
          cell: (version) => version.devices?.toLocaleString('en') ?? 'Unknown',
        },
        {
          title: 'Crash-free',
          fit: true,
          keep: true,
          cell: (version) =>
            version.crash_free == null
              ? 'Unknown'
              : rateText(version.crash_free),
        },
        ...(anrs().size > 0
          ? [
              {
                title: 'ANRs',
                fit: true,
                cell: (version: VersionUse) => (
                  <Lines quiet={!anrs().get(version.build)}>
                    {anrs().get(version.build) ?? 'Too few users'}
                  </Lines>
                ),
              },
            ]
          : []),
      ]}
    />
  )
}

/** Whether Crashlytics says who has each version of an app on a store. */
export function useCounted(
  projectId: () => string,
  store: () => ReleaseStore,
): () => StoreVersionUse | undefined {
  const app = useKnown(projectId)
  return () => {
    const found = storeOf(app(), store())
    return found && found.versions.length > 0 ? found : undefined
  }
}

/** On the Health tab: every version of a store, over time and now. */
export function AppVersions(props: {
  store: StoreVersionUse
  rated: ReadonlyArray<StoreVersionVitals>
}) {
  return (
    <>
      <Spread
        title={`${PHONES[props.store.store]} versions`}
        store={props.store}
      />
      <UseTable store={props.store} rated={props.rated} />
    </>
  )
}

/** On the Health tab of an app without Firebase: what it would add. */
export function ConnectFirebase(props: { projectId: string }) {
  const app = useKnown(() => props.projectId)
  return (
    <Show when={app()?.connected === false}>
      <Section>
        <Row
          title="Connect Firebase"
          meta="Devices and crashes by version"
          href={links.appStores(props.projectId)}
        />
      </Section>
    </Show>
  )
}
