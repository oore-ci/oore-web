// One release: where it stands in its store, what comes next, what the
// store said, and everything that happened to it.
import type { ReleaseDetailResponse } from '@oore/client/models'
import { getReleaseOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, For, Show } from 'solid-js'
import { scoped } from '../data/cache'
import { client } from '../data/client'
import { links } from '../data/links'
import {
  destination,
  historyTitle,
  isStaged,
  nextStep,
  releaseDial,
  releaseTicket,
  schedule,
  stateLabel,
  storeSaid,
  versionLabel,
} from '../data/releases'
import { nowSeconds, since } from '../data/time'
import {
  ActButton,
  Board,
  Log,
  Page,
  Row,
  Section,
  Verdict,
  type Act,
  type Crumb,
  type Fact,
  type MenuItem,
} from '../kit'
import { CrashMeter } from './crash-meter'
import { DetailRoute } from './detail-route'
import { useReleaseActs } from './release-acts'
import { usePromotion } from './release-promote'

function ReleasePage(props: { detail: ReleaseDetailResponse }) {
  const release = () => props.detail.release
  const acts = useReleaseActs()

  const crumbs = (): Array<Crumb> => [
    {
      title: release().project_name ?? 'App',
      href: links.app(release().project_id),
      app: {
        id: release().project_id,
        name: release().project_name ?? 'App',
      },
    },
    { title: 'Releases', href: links.appReleases(release().project_id) },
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
    const frozen = promotion.frozen()
    return [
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
        ? [{ label: 'Approved by', value: now.approved_by_email }]
        : []),
      ...(frozen ? [{ label: 'Frozen', value: frozen }] : []),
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
  const action = (): Act | undefined =>
    acts.lead(release()) ?? promotion.act()
  const menu = (): Array<MenuItem> => {
    const promote = acts.lead(release()) ? promotion.act() : undefined
    return [
      ...(promote?.onAct
        ? [{ title: promote.verb, onAct: promote.onAct }]
        : []),
      ...acts.rest(release()),
    ]
  }
  const halt = () => acts.pair(release()).find((act) => act.plain)
  const hero = createMemo(() => releaseTicket(release(), nowSeconds()))
  const said = () =>
    storeSaid(release()).map((text, index) => ({
      n: index + 1,
      text,
      kind: 'err' as const,
    }))

  return (
    <Page
      title={versionLabel(release())}
      crumbs={crumbs()}
      meta={destination(release()).replace(' · ', ' ')}
      board={
        <Board label={destination(release())}>
          <Verdict
            state={releaseDial(release())}
            share={release().rollout_fraction}
            big={isStaged(release()) ? hero().big : undefined}
            small={isStaged(release()) ? 'of users' : undefined}
            title={stateLabel(release())}
            why={nextStep(release(), nowSeconds())}
            facts={[
              `${since(release().updated_at)} in this state`,
              `${since(release().created_at)} since it was sent`,
            ]}
          >
            <CrashMeter release={release()} />
            <Show when={halt()}>{(act) => <ActButton act={act()} />}</Show>
          </Verdict>
        </Board>
      }
      facts={facts()}
      action={action()}
      menu={menu()}
    >
      <Show when={said().length > 0}>
        <Log of={release().id} title={console()} state="bad" lines={said()} />
      </Show>
      <promotion.Rows />
      <Show when={props.detail.history.length > 0}>
        <Section title="History">
          <For each={props.detail.history} keyed={(entry) => entry.id}>
            {(entry) => (
              <Row
                face={entry().actor_email ?? 'Oore'}
                title={historyTitle(entry())}
                meta={[entry().actor_email, entry().reason]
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
