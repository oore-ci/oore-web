// A tester's Home: the newest build of each app, ready to put on a phone.
import type { Artifact, Build } from '@oore/client/models'
import { createSignal, For, Show } from 'solid-js'
import { appOf } from '../data/builds'
import { installFor, installsOn, thisDevice } from '../data/installs'
import { links } from '../data/links'
import { afterInstall } from '../data/phone-code'
import { versionOf } from '../data/tester-build'
import { nowSeconds, since } from '../data/time'
import { useBuildFiles, useTesterBuilds } from '../data/use-tester-builds'
import { Button, Empty, Page, Row, Section, Sheet } from '../kit'
import { PhoneCode } from './phone-code'
import { usePushToggle } from './push-toggle'
import { useArtifactOpen } from './screen-helpers'
import { joinMeta } from '../data/words'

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
            {(build) => <Earlier build={build()} />}
          </For>
        </Section>
      </Show>
    </Page>
  )
}

function NewestBuilds(props: { builds: Array<Build> }) {
  const files = useBuildFiles(() => props.builds)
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
            files={files.of(build().id)}
            onShow={() => show(build())}
          />
        )}
      </For>
      <Show when={files.failed()}>
        <Empty
          title="The install files did not load"
          action={{ verb: 'Try again', onAct: files.retry }}
        />
      </Show>
      <Sheet
        open={showing()}
        title={`Open ${shown()?.context?.project_name ?? 'it'} on your phone`}
        verb="Done"
        reads
        onClose={() => setShowing(false)}
        onDone={() => setShowing(false)}
      >
        <PhoneCode
          value={`${location.origin}${links.build(shown()?.id ?? '')}`}
          label="Opens the build on a phone"
        />
      </Sheet>
    </Section>
  )
}

/** One to go back to: its version is how a tester knows it. */
function Earlier(props: { build: Build }) {
  const app = () => appOf(props.build)
  return (
    <Row
      app={app()}
      title={`${app()?.name ?? 'Build'} ${versionOf(props.build)}`}
      meta={props.build.commit_title}
      href={links.build(props.build.id)}
      when={since(props.build.finished_at ?? props.build.created_at)}
    />
  )
}

function Newest(props: {
  build: Build
  files: Array<Artifact>
  onShow: () => void
}) {
  const { openingId, open } = useArtifactOpen()
  const [asked, setAsked] = createSignal(false)
  const device = thisDevice()
  const mine = () => installFor(props.files, device, nowSeconds())
  const on = () => installsOn(props.files, nowSeconds())
  const app = () => props.build.context?.project_name ?? props.build.project_id
  const ended = () => props.build.finished_at ?? props.build.created_at
  /** A phone that installs it has no use for the list of phones. */
  const meta = () =>
    (asked() ? afterInstall(device) : undefined) ??
    joinMeta(versionOf(props.build), mine() ? undefined : on(), since(ended()))
  const install = async (file: Artifact) => {
    if (await open(file, 'install')) setAsked(true)
  }
  return (
    <Row
      app={{ id: props.build.project_id, name: app() }}
      title={app()}
      meta={meta()}
      href={links.build(props.build.id)}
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
              onClick={() => void install(file())}
            >
              Install
            </Button>
          )}
        </Show>
      </Show>
    </Row>
  )
}
