// Who has a version and how it does for them, on a release, on a build and
// on an app's Health tab.
import type { Release, ReleaseStore } from '@oore/client/models'
import { createMemo, For, Show } from 'solid-js'
import { answer } from '../data/answer'
import { links } from '../data/links'
import {
  activeText,
  dayNames,
  devicesText,
  eventLine,
  rateText,
  shareText,
  useAppUse,
  useLines,
  useOfRelease,
  useStats,
  type StoreUse,
  type VersionUse,
} from '../data/version-use'
import { Lines, Place, Row, Section, Shares, Stats, Table } from '../kit'

const PHONES = { google_play: 'Android', app_store: 'iPhone' } satisfies Record<
  ReleaseStore,
  string
>

/** The answer, once it is there: no page waits for it. */
function useKnown(projectId: () => string) {
  const asked = useAppUse(projectId)
  return () => (asked.isSuccess ? (answer(asked) ?? undefined) : undefined)
}

function Spread(props: { title: string; store: StoreUse; code?: number }) {
  return (
    <Section title={props.title} aside="Devices active each day">
      <Shares
        label="Share of active devices"
        days={dayNames(props.store)}
        lines={useLines(props.store, props.code)}
      />
    </Section>
  )
}

function NewIssues(props: { of: VersionUse }) {
  return (
    <Show when={props.of.issues.length > 0}>
      <Section
        title={`New in ${props.of.name}`}
        count={props.of.issues.length}
        aside="Crashlytics"
      >
        <For each={props.of.issues} keyed={(issue) => issue.id}>
          {(issue) => (
            <Row
              title={issue().title}
              meta={<Place at={issue().location} />}
              href={issue().url}
              badge={
                issue().signal === 'fresh'
                  ? { is: 'bad', text: 'New' }
                  : { is: 'need', text: 'Came back' }
              }
              end={{ text: devicesText(issue().devices) }}
            />
          )}
        </For>
      </Section>
    </Show>
  )
}

function Events(props: { of: VersionUse; before: string }) {
  return (
    <Section title="Key events" aside="Share of people, 7 days" bare>
      <Table
        label="Key events"
        items={props.of.events}
        id={(event) => event.name}
        columns={[
          { title: 'Event', cell: (event) => event.name },
          {
            title: 'Change',
            fit: true,
            keep: true,
            cell: (event) => (
              <Lines quiet={!eventLine(event).fell}>
                {eventLine(event).fell ?? 'About the same'}
              </Lines>
            ),
          },
          {
            title: props.of.name,
            fit: true,
            keep: true,
            cell: (event) => eventLine(event).own,
          },
          {
            title: props.before,
            fit: true,
            cell: (event) => eventLine(event).before,
          },
        ]}
      />
    </Section>
  )
}

/** On a release: the three numbers, who has it, and what is new in it. */
export function ReleaseUse(props: { release: Release }) {
  const app = useKnown(() => props.release.project_id)
  const found = createMemo(() => useOfRelease(app(), props.release))
  return (
    <Show when={found()}>
      {(use) => (
        <>
          <Stats of={useStats(use().own, props.release)} />
          <Show when={!use().own.testers && use().own.shares.at(-1)}>
            <Spread
              title="Which version devices have"
              store={use().store}
              code={use().own.code}
            />
          </Show>
          <Show when={app()?.firebase === false}>
            <Section>
              <Row
                title="Firebase is not connected"
                meta="It counts devices and crashes by version"
                href={links.appStores(props.release.project_id)}
              />
            </Section>
          </Show>
          <NewIssues of={use().own} />
          <Show when={use().own.events.length > 0 && use().before}>
            {(before) => <Events of={use().own} before={before().name} />}
          </Show>
        </>
      )}
    </Show>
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
      const own = useOfRelease(app(), release)?.own
      if (!own || seen.has(release.store)) return []
      seen.add(release.store)
      return [{ release, own }]
    })
  })
  const says = (own: VersionUse) =>
    own.testers
      ? `${own.testers.installs} of ${own.testers.invited} testers`
      : own.opened && `${activeText(own.opened)}, 7 days`
  return (
    <Show when={rows().length > 0}>
      <Section title="In use">
        <For each={rows()} keyed={(row) => row.release.id}>
          {(row) => (
            <Row
              title={PHONES[row().release.store]}
              meta={
                row().own.crashFree
                  ? `${rateText(row().own.crashFree?.value ?? 0)} crash-free`
                  : undefined
              }
              href={links.release(row().release.id)}
              end={{ text: says(row().own) ?? 'Unknown' }}
            />
          )}
        </For>
      </Section>
    </Show>
  )
}

function UseTable(props: { store: StoreUse }) {
  const android = () => props.store.store === 'google_play'
  return (
    <Table
      label="Versions"
      items={props.store.versions.filter((each) => !each.testers)}
      id={(version) => String(version.code)}
      columns={[
        {
          title: 'Version',
          cell: (version) => (
            <Lines>{`${version.name} (${version.code})`}</Lines>
          ),
        },
        {
          title: 'Today',
          fit: true,
          keep: true,
          cell: (version) => shareText(version.shares.at(-1)) ?? 'None',
        },
        {
          title: 'Active, 7 days',
          fit: true,
          cell: (version) =>
            version.opened?.value.toLocaleString('en') ?? 'Unknown',
        },
        ...(android()
          ? [
              {
                title: 'Installed',
                fit: true,
                cell: (version: VersionUse) => (
                  <Lines quiet={!version.installed}>
                    {version.installed?.value.toLocaleString('en') ?? 'Not yet'}
                  </Lines>
                ),
              },
            ]
          : []),
        {
          title: 'Crash-free',
          fit: true,
          keep: true,
          cell: (version) =>
            version.crashFree ? rateText(version.crashFree.value) : 'Unknown',
        },
        ...(android()
          ? [
              {
                title: 'ANRs',
                fit: true,
                cell: (version: VersionUse) => (
                  <Lines quiet={!version.anrs}>
                    {version.anrs
                      ? rateText(version.anrs.value)
                      : 'Too few users'}
                  </Lines>
                ),
              },
            ]
          : []),
      ]}
    />
  )
}

/** On the Health tab: every version of each store, over time and now. */
export function AppVersions(props: { projectId: string; store: ReleaseStore }) {
  const app = useKnown(() => props.projectId)
  const store = () => app()?.stores.find((each) => each.store === props.store)
  return (
    <Show when={store()}>
      {(use) => (
        <>
          <Spread title={`${PHONES[props.store]} versions`} store={use()} />
          <UseTable store={use()} />
        </>
      )}
    </Show>
  )
}

/** Who says what, and up to when. */
export function UseSources(props: { projectId: string }) {
  const app = useKnown(() => props.projectId)
  return (
    <Show when={app()?.sources.length}>
      <Section title="Where the numbers come from">
        <For each={app()?.sources ?? []} keyed={(source) => source.id}>
          {(source) => (
            <Row
              title={source().title}
              meta={source().says}
              badge={
                source().wrong
                  ? { is: 'wait', text: 'Not connected' }
                  : undefined
              }
              at={source().through}
            />
          )}
        </For>
      </Section>
    </Show>
  )
}
