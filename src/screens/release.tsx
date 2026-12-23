// One release: where it stands in its store, what comes next, what the
// store said, and everything that happened to it.
import type { ReleaseDetailResponse } from '@oore/client/models'
import { getReleaseOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, For, Show } from 'solid-js'
import { scoped } from '../data/cache'
import { client } from '../data/client'
import { links } from '../data/links'
import { usePeople } from '../data/people'
import {
  historyTitle,
  nextStep,
  placeOf,
  releaseSays,
  schedule,
  stopsOf,
  storeSaid,
  versionLabel,
} from '../data/releases'
import { testflightEnds } from '../data/testflight-expiry'
import { ago, moment, nowSeconds, since } from '../data/time'
import {
  Log,
  Page,
  Row,
  Section,
  Track,
  type Act,
  type Crumb,
  type Fact,
  type MenuItem,
} from '../kit'
import { HealthBeside } from './app-health'
import { CrashMeter } from './crash-meter'
import { DetailRoute } from './detail-route'
import { useReleaseActs } from './release-acts'
import { Person } from './person'
import { ReleaseNotes } from './release-notes'
import { usePromotion } from './release-promote'

function ReleasePage(props: { detail: ReleaseDetailResponse }) {
  const release = () => props.detail.release
  const acts = useReleaseActs()
  const people = usePeople()
  const who = (email: string | null | undefined) =>
    email ? people.named(email) : 'Oore'

  const crumbs = (): Array<Crumb> => [
    {
      title: release().project_name ?? 'App',
      href: links.app(release().project_id),
      app: {
        id: release().project_id,
        name: release().project_name ?? 'App',
      },
    },
    {
      title: placeOf(release()),
      href: links.appReleases(release().project_id),
    },
    { title: versionLabel(release()) },
  ]
  const console = () =>
    release().store === 'app_store' ? 'App Store Connect' : 'Play Console'
  const facts = (): Array<Fact> => {
    const now = release()
    const staged =
      now.state === 'rolling' ||
      now.state === 'paused' ||
      now.state === 'halted'
    const build = now.build_id ? links.build(now.build_id) : undefined
    const plan = schedule(now)
    const ends = testflightEnds(now)
    return [
      { label: 'Version', value: versionLabel(now) },
      { label: 'Goes to', value: placeOf(now) },
      { label: 'Sent', value: ago(nowSeconds() - now.created_at) },
      ...(staged && plan ? [{ label: 'Schedule', value: plan }] : []),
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
                  {console()}
                </a>
              ),
            },
          ]
        : []),
    ]
  }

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
  const stops = createMemo(() => stopsOf(release(), nowSeconds()))
  const said = () =>
    storeSaid(release()).map((text, index) => ({
      n: index + 1,
      text,
      kind: 'err' as const,
    }))

  return (
    <Page
      title={releaseSays(release(), nowSeconds()).title}
      name={versionLabel(release())}
      crumbs={crumbs()}
      state={held()}
      why={nextStep(release(), nowSeconds())}
      about="Release"
      side={
        <>
          <Show when={release().crash_rate != null}>
            <Section title="Crashes">
              <CrashMeter release={release()} />
            </Section>
          </Show>
          <HealthBeside
            projectId={release().project_id}
            store={release().store}
          />
        </>
      }
      facts={facts()}
      action={action()}
      other={acts.stop(release())}
      menu={menu()}
    >
      <Track label="On its way" stops={stops()} />
      <Show when={said().length > 0}>
        <Log of={release().id} title={console()} state="bad" lines={said()} />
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
                meta={[who(entry().actor_email), entry().reason]
                  .filter(Boolean)
                  .join(' · ')}
                when={since(entry().at)}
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
