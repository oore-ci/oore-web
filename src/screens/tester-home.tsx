// A tester's Home: the newest build of each app, ready to put on a phone.
import type { Artifact, Build } from '@oore/client/models'
import { createSignal, For, Show } from 'solid-js'
import { installFor, installsOn, thisDevice } from '../data/installs'
import { links } from '../data/links'
import { versionOf } from '../data/tester-build'
import { nowSeconds, since } from '../data/time'
import { useBuildFiles, useTesterBuilds } from '../data/use-tester-builds'
import { Button, Empty, Page, Qr, Row, Section, Sheet } from '../kit'
import { BuildRow } from './build-row'
import { usePushToggle } from './push-toggle'
import { useArtifactOpen } from './screen-helpers'

/** Earlier builds are for going back a few versions, not for browsing. */
const EARLIER = 12

export default function TesterHome() {
  const sorted = useTesterBuilds()
  const push = usePushToggle()
  return (
    <Page
      title="Install"
      menu={
        push.offered()
          ? [
              push.on()
                ? {
                    title: 'Stop telling me about builds',
                    onAct: () => void push.turn(false),
                  }
                : {
                    title: 'Tell me about new builds',
                    onAct: () => void push.turn(true),
                  },
            ]
          : undefined
      }
    >
      <Show
        when={sorted().newest.length > 0}
        fallback={<Empty title="No builds to test yet" />}
      >
        <NewestBuilds builds={sorted().newest} />
      </Show>
      <Show when={sorted().earlier.length > 0}>
        <Section
          title="Earlier"
          all={{ title: 'All builds', href: links.builds() }}
        >
          <For
            each={sorted().earlier.slice(0, EARLIER)}
            keyed={(build) => build.id}
          >
            {(build) => <BuildRow build={build()} />}
          </For>
        </Section>
      </Show>
    </Page>
  )
}

function NewestBuilds(props: { builds: Array<Build> }) {
  const filesOf = useBuildFiles(() => props.builds)
  // Where the page is not on a phone, a phone takes it from the screen.
  const [shown, setShown] = createSignal<Build>()
  const [showing, setShowing] = createSignal(false)
  const show = (build: Build) => {
    setShown(build)
    setShowing(true)
  }
  return (
    <Section title="Newest">
      <For each={props.builds} keyed={(build) => build.id}>
        {(build) => (
          <Newest
            build={build()}
            files={filesOf(build().id)}
            onShow={() => show(build())}
          />
        )}
      </For>
      <Sheet
        open={showing()}
        title={`Open ${shown()?.context?.project_name ?? 'it'} on your phone`}
        verb="Done"
        reads
        onClose={() => setShowing(false)}
        onDone={() => setShowing(false)}
      >
        <Row
          title={
            <Qr
              value={`${location.origin}${links.build(shown()?.id ?? '')}`}
              label="Opens the build on a phone"
            />
          }
        />
      </Sheet>
    </Section>
  )
}

function Newest(props: {
  build: Build
  files: Array<Artifact>
  onShow: () => void
}) {
  const { openingId, open } = useArtifactOpen()
  const device = thisDevice()
  const mine = () => installFor(props.files, device, nowSeconds())
  const on = () => installsOn(props.files, nowSeconds())
  const app = () => props.build.context?.project_name ?? props.build.project_id
  const ended = () => props.build.finished_at ?? props.build.created_at
  return (
    <Row
      app={{ id: props.build.project_id, name: app() }}
      title={app()}
      meta={[versionOf(props.build), on()].filter(Boolean).join(' · ')}
      href={links.build(props.build.id)}
      when={since(ended())}
    >
      <Show when={on()}>
        <Show
          when={mine()}
          fallback={
            <Button onClick={() => props.onShow()}>
              {device === 'other' ? 'Show code' : 'Other phone'}
            </Button>
          }
        >
          {(file) => (
            <Button
              primary
              pending={openingId() === file().id}
              onClick={() => void open(file(), 'install')}
            >
              Install
            </Button>
          )}
        </Show>
      </Show>
    </Row>
  )
}
