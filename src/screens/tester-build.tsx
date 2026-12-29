// A build as a tester opens it: what is new in it, and its apps, ready to
// put on the phone in hand.
import type {
  Artifact,
  BuildDetailResponse,
  DeviceRegistration,
} from '@oore/client/models'
import { listArtifactsOptions } from '@oore/client/solid-query'
import type { JSX } from '@solidjs/web'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, createSignal, For, Show } from 'solid-js'
import { answer } from '../data/answer'
import { isGoing, verdict } from '../data/builds'
import { optional } from '../data/cache'
import { client } from '../data/client'
import { fileSize } from '../data/files'
import { thisAppleDevice, thisDevice } from '../data/installs'
import { links } from '../data/links'
import { afterInstall } from '../data/phone-code'
import {
  appRows,
  EMBEDDED_BROWSER,
  mayRegister,
  registering,
  releaseTitle,
} from '../data/tester-build'
import { nowSeconds, thisSecond } from '../data/time'
import {
  keepRegistration,
  keptRegistration,
  useRegistration,
  useReleaseNotes,
  useStartRegistration,
} from '../data/use-tester-build'
import {
  Button,
  Empty,
  Mono,
  Page,
  Prose,
  Row,
  Section,
  type Fact,
} from '../kit'
import { TesterNotes, useNoteSheet } from './build-notes'
import { PhoneCode } from './phone-code'
import { useActionRunner, useArtifactOpen } from './screen-helpers'

/** Follows a registration that was started, and says where it stands. */
function Registering(props: {
  id: string
  /** What the daemon said when it was started just now. */
  started: DeviceRegistration | undefined
  /** The way to start over once this one can go nowhere. */
  again: JSX.Element
}) {
  const followed = useRegistration(() => props.id)
  const now = () =>
    registering(
      (followed.isSuccess ? followed.data : undefined) ?? props.started,
    )
  return (
    <Row
      state={now().waiting ? 'run' : 'none'}
      title={thisAppleDevice()}
      meta={now().line}
    >
      <Show when={now().profile}>
        {(profile) => <Button href={profile()}>Get the profile</Button>}
      </Show>
      {/* It failed, expired or is gone, and never comes back from that. */}
      <Show when={followed.isSuccess && !now().waiting && !now().done}>
        {props.again}
      </Show>
    </Row>
  )
}

function ThisDevice(props: { pipelineId: string }) {
  const runner = useActionRunner()
  const start = useStartRegistration(() => props.pipelineId)
  const [started, setStarted] = createSignal<DeviceRegistration>()
  // Installing the profile leaves the page, so it remembers what it follows.
  const [following, setFollowing] = createSignal(() =>
    keptRegistration(props.pipelineId),
  )
  const register = async () => {
    const made = await runner.run(() => start.mutate(), {
      failed: 'Could not register this device',
    })
    if (!made) return
    keepRegistration(props.pipelineId, made.id)
    setStarted(made)
    setFollowing(made.id)
  }
  const button = () => (
    <Button pending={start.isPending} onClick={() => void register()}>
      Register
    </Button>
  )
  return (
    <Show
      when={following()}
      fallback={
        <Row title={thisAppleDevice()} meta={registering(undefined).line}>
          {button()}
        </Row>
      }
    >
      {(id) => <Registering id={id()} started={started()} again={button()} />}
    </Show>
  )
}

export function TesterBuild(props: { detail: BuildDetailResponse }) {
  const { openingId, open } = useArtifactOpen()
  /** The file the phone was handed, whose row says what comes next. */
  const [asked, setAsked] = createSignal<string>()
  const press = async (file: Artifact, how: 'install' | 'download') => {
    if ((await open(file, how)) && how === 'install') setAsked(file.id)
  }
  const build = () => props.detail.build
  const device = thisDevice()
  const going = createMemo(() => isGoing(build()))
  const listed = useQuery(() =>
    optional(
      listArtifactsOptions({
        client: client(),
        path: { build_id: build().id },
      }),
    ),
  )
  /** Spared, so a request that failed answers nothing at all. */
  const missing = () => listed.isSuccess && listed.data === null
  const notes = useNoteSheet(build)
  const written = useReleaseNotes(
    () => build().project_id,
    () => build().version_name,
  )
  const rows = () =>
    appRows(answer(listed)?.artifacts ?? [], device, nowSeconds())
  const state = () =>
    device === 'webview' && rows().some((row) => row.act === 'install')
      ? { is: 'need' as const, text: EMBEDDED_BROWSER }
      : verdict(
          build(),
          [],
          props.detail.queue,
          going() ? thisSecond() : nowSeconds(),
        )
  const facts = (): Array<Fact> =>
    [
      { label: 'Change', value: build().commit_title },
      {
        label: 'Branch',
        value: build().branch ? <Mono>{build().branch}</Mono> : undefined,
      },
      { label: 'By', value: build().commit_author },
    ].flatMap((fact) =>
      fact.value ? [{ label: fact.label, value: fact.value }] : [],
    )
  const said = () =>
    answer(written, !!build().version_name)?.text.trim() ||
    build().changelog?.trim()

  return (
    <Page
      title={releaseTitle(build())}
      crumbs={[{ title: 'Builds', href: links.builds() }]}
      state={state()}
      facts={facts()}
      action={{ ...notes.act(), plain: true }}
    >
      <Show
        when={rows().length > 0}
        fallback={
          <Show
            when={!missing()}
            fallback={
              <Empty
                title="The files did not load"
                action={{
                  verb: 'Try again',
                  pending: listed.isFetching,
                  onAct: () => void listed.refetch(),
                }}
              />
            }
          >
            <Show when={listed.isSuccess && !going()}>
              <Empty title="This build has nothing to install" />
            </Show>
          </Show>
        }
      >
        <Section title="Install">
          <For each={rows()} keyed={(row) => row.file.id}>
            {(row) => (
              <Row
                title={row().title}
                meta={
                  (asked() === row().file.id && afterInstall(device)) ||
                  (row().file.file_size
                    ? fileSize(row().file.file_size ?? 0)
                    : '')
                }
              >
                <Show when={row().act} fallback={row().why}>
                  {(how) => (
                    <Button
                      primary={how() === 'install'}
                      pending={openingId() === row().file.id}
                      onClick={() => void press(row().file, how())}
                    >
                      {how() === 'install' ? 'Install' : 'Download'}
                    </Button>
                  )}
                </Show>
              </Row>
            )}
          </For>
          <Show when={mayRegister(rows(), device)}>
            <ThisDevice pipelineId={build().pipeline_id} />
          </Show>
          <Show when={device === 'other'}>
            <PhoneCode
              title="Open on your phone"
              value={location.href}
              label="Opens this page on a phone"
            />
          </Show>
        </Section>
      </Show>
      <Show when={said()}>
        {(text) => (
          <Section title="Release notes">
            <Row title={<Prose text={text()} />} />
          </Section>
        )}
      </Show>
      <TesterNotes buildId={build().id} />
      <notes.Sheet />
    </Page>
  )
}
