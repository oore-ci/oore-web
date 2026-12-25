// One release: where it stands in its store, what comes next, what the
// store said, and everything that happened to it.
import type { ReleaseDetailResponse } from '@oore/client/models'
import {
  getReleaseOptions,
  listReleasesOptions,
} from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, For, Show } from 'solid-js'
import { optional, scoped } from '../data/cache'
import { client } from '../data/client'
import { links } from '../data/links'
import { usePeople } from '../data/people'
import {
  appOf,
  historyReason,
  historyTitle,
  isStaged,
  moveLine,
  nameOf,
  nextInLine,
  phasedFacts,
  percent,
  placeOf,
  releaseSays,
  replacedBy,
  schedule,
  stopsOf,
  storeSaid,
  versionLabel,
} from '../data/releases'
import { testflightEnds } from '../data/testflight-expiry'
import { submissionFact } from '../data/submission'
import { moment, nowSeconds } from '../data/time'
import {
  Log,
  Page,
  Row,
  Section,
  Track,
  When,
  type Act,
  type Crumb,
  type Fact,
  type MenuItem,
} from '../kit'
import { ReleaseHealth } from './release-crashes'
import { DetailRoute } from './detail-route'
import { useReleaseActs } from './release-acts'
import { Person } from './person'
import { ReleaseNotes } from './release-notes'
import { ReleaseUse } from './version-use'
import { usePromotion } from './release-promote'
import { joinMeta } from '../data/words'
import { consoleOf } from '../data/release-decisions'

/** The same as the app's own list asks for, so it is asked once. */
const MOST = 200

function ReleasePage(props: { detail: ReleaseDetailResponse }) {
  const release = () => props.detail.release
  const acts = useReleaseActs()
  const people = usePeople()
  const who = (email: string | null | undefined) =>
    email ? people.named(email) : 'Oore'

  const crumbs = (): Array<Crumb> => [
    { title: 'Releases', href: links.releases() },
  ]
  const facts = (): Array<Fact> => {
    const now = release()
    const build = now.build_id ? links.build(now.build_id) : undefined
    const plan = schedule(now)
    const ends = testflightEnds(now)
    const submits = submissionFact(now)
    return [
      { label: 'Version', value: versionLabel(now) },
      { label: 'Goes to', value: placeOf(now) },
      { label: 'Sent', value: <When at={now.created_at} /> },
      ...(isStaged(now) && plan ? [{ label: 'Schedule', value: plan }] : []),
      ...(submits ? [{ label: 'To App Review', value: submits }] : []),
      ...phasedFacts(now),
      ...(build
        ? [
            {
              label: 'Build',
              value: <a href={build}>#{now.build_number ?? 'build'}</a>,
            },
          ]
        : []),
      ...(now.approved_by_email
        ? [
            {
              label: 'Approved by',
              value: <Person email={now.approved_by_email} />,
            },
          ]
        : []),
      ...(ends
        ? [
            {
              label: ends > nowSeconds() ? 'Expires' : 'Expired',
              value: moment(ends, nowSeconds()),
            },
          ]
        : []),
      ...(now.console_url
        ? [
            {
              label: 'Store',
              value: (
                <a href={now.console_url} target="_blank" rel="noreferrer">
                  {consoleOf(release())}
                </a>
              ),
            },
          ]
        : []),
    ]
  }

  // One that everybody had until a newer one came is no longer live.
  const others = useQuery(() =>
    optional(
      listReleasesOptions({
        client: client(),
        query: { project_id: release().project_id, limit: MOST },
      }),
    ),
  )
  const all = () => (others.isSuccess ? (others.data?.releases ?? []) : [])
  const newer = createMemo(() => replacedBy(release(), all()))
  const promotion = usePromotion(release)
  // A release with nothing of its own to do leads with its promotion.
  const action = (): Act | undefined => acts.lead(release()) ?? promotion.act()
  const menu = (): Array<MenuItem> => {
    const promote = acts.lead(release()) ? promotion.act() : undefined
    return [
      ...(promote?.onAct
        ? [{ title: promote.verb, onAct: promote.onAct }]
        : []),
      ...acts.rest(release()),
    ]
  }
  const held = () => {
    const why = promotion.frozen()
    return why ? { is: 'need' as const, text: `Frozen: ${why}` } : undefined
  }
  const title = () => {
    if (newer()) return `${nameOf(release())} was replaced`
    const says = releaseSays(release(), nowSeconds()).title
    const app = release().project_name
    return app ? `${app} ${says}` : says
  }
  const why = () => {
    const next = newer()
    if (next) return `${versionLabel(next)} took its place`
    const coming = nextInLine(release(), all())
    return coming
      ? `${versionLabel(coming)} is with ${percent(coming.rollout_fraction)} of users`
      : moveLine(release(), nowSeconds(), acts.frozen(release()))
  }
  const stops = createMemo(() => stopsOf(release(), nowSeconds()))
  const said = () =>
    storeSaid(release()).map((text, index) => ({
      n: index + 1,
      text,
      kind: 'err' as const,
    }))

  return (
    <Page
      title={title()}
      name={release().version_name ?? versionLabel(release())}
      crumbs={crumbs()}
      app={appOf(release())}
      state={held()}
      why={why()}
      about="Release"
      side={<ReleaseHealth release={release()} />}
      facts={facts()}
      action={action()}
      other={acts.beside(release())}
      menu={menu()}
    >
      <Track label="On its way" stops={stops()} />
      <ReleaseUse release={release()} />
      <Show when={said().length > 0}>
        <Log
          of={release().id}
          title={consoleOf(release())}
          state="bad"
          lines={said()}
        />
      </Show>
      <promotion.Rows />
      <Show when={release().version_name}>
        {(version) => (
          <ReleaseNotes
            projectId={release().project_id}
            version={version()}
            edits={promotion.writes()}
          />
        )}
      </Show>
      <Show when={props.detail.history.length > 0}>
        <Section title="History">
          <For each={props.detail.history} keyed={(entry) => entry.id}>
            {(entry) => (
              <Row
                face={who(entry().actor_email)}
                title={historyTitle(entry())}
                meta={joinMeta(
                  who(entry().actor_email),
                  historyReason(entry()),
                )}
                at={entry().at}
              />
            )}
          </For>
        </Section>
      </Show>
      <promotion.Sheet />
      <acts.Sheet />
    </Page>
  )
}

export default function ReleaseScreen() {
  return (
    <DetailRoute
      param="releaseId"
      ask={(releaseId) =>
        useQuery(() =>
          scoped(
            getReleaseOptions({
              client: client(),
              path: { release_id: releaseId },
            }),
          ),
        )
      }
    >
      {(detail) => <ReleasePage detail={detail()} />}
    </DetailRoute>
  )
}
