// What an app still needs before a build of it can reach a store. The list
// goes away with the first release.
import type { BuildPlatform, ProjectDetailResponse } from '@oore/client/models'
import {
  getProjectStoresOptions,
  listProjectCredentialsOptions,
} from '@oore/client/solid-query'
import { useNavigate } from '@solidjs/router'
import { useQuery } from '@tanstack/solid-query'
import { createSignal, For, Show } from 'solid-js'
import { answer } from '../data/answer'
import { optional } from '../data/cache'
import { client } from '../data/client'
import { isSigning } from '../data/credentials'
import { copyText } from '../data/files'
import { links } from '../data/links'
import { Button, Callout, Row, Section, Sheet } from '../kit'

const LINES = [
  {
    on: 'android',
    code: 'publish:\n  play:\n    track: internal',
  },
  {
    on: 'ios',
    code: 'publish:\n  app_store:\n    destination: testflight',
  },
] as const
type Phone = (typeof LINES)[number]['on']
const SIGNED_BY = { android: 'Android keystore', ios: 'iOS certificate' }
const SOLD_IN = { android: 'Google Play', ios: 'App Store' }

export function PublishSteps(props: {
  detail: ProjectDetailResponse
  /** What its pipelines build. */
  platforms: ReadonlyArray<BuildPlatform>
}) {
  const navigate = useNavigate()
  const projectId = () => props.detail.project.id
  const path = () => ({ project_id: projectId() })
  const stores = useQuery(() =>
    optional(getProjectStoresOptions({ client: client(), path: path() })),
  )
  const keys = useQuery(() =>
    optional(listProjectCredentialsOptions({ client: client(), path: path() })),
  )
  const signs = () =>
    props.detail.setup?.release_signing ||
    (answer(keys)?.credentials ?? []).some(isSigning)
  const connected = () =>
    Boolean(answer(stores)?.app_store ?? answer(stores)?.google_play)
  /** A pipeline's saved settings may publish; a file says so by a release. */
  const publishes = () => props.detail.setup?.store_publishing === true
  /** Only what the app is built for, or both before that is known. */
  const wanted = () => {
    const own = LINES.filter(({ on }) => props.platforms.includes(on))
    return own.length > 0 ? own : LINES
  }
  const names = (words: Record<Phone, string>) =>
    wanted()
      .map(({ on }) => words[on])
      .join(' or ')
  const [shown, setShown] = createSignal(false)
  return (
    <Show when={answer(stores) && answer(keys)}>
      <Section title="Publish to a store">
        <Row
          state={signs() ? 'ok' : 'wait'}
          title="Signing files"
          meta={signs() ? undefined : names(SIGNED_BY)}
        >
          <Show when={!signs()}>
            <Button onClick={() => navigate(links.appCredentials(projectId()))}>
              Add
            </Button>
          </Show>
        </Row>
        <Row
          state={connected() ? 'ok' : 'wait'}
          title="Store account"
          meta={connected() ? undefined : names(SOLD_IN)}
        >
          <Show when={!connected()}>
            <Button onClick={() => navigate(links.appStores(projectId()))}>
              Connect
            </Button>
          </Show>
        </Row>
        <Row
          state={publishes() ? 'ok' : 'wait'}
          title="Publish step"
          meta={publishes() ? undefined : 'A few lines in the workflow file'}
        >
          <Show when={!publishes()}>
            <Button onClick={() => setShown(true)}>Show lines</Button>
          </Show>
        </Row>
      </Section>
      <Sheet
        open={shown()}
        title="Publish step"
        verb="Close"
        reads
        onClose={() => setShown(false)}
        onDone={() => setShown(false)}
      >
        <For each={wanted()} keyed={(lines) => lines.on}>
          {(lines) => (
            <Callout
              is="none"
              title={`Under targets, ${lines().on}`}
              code={lines().code}
              acts={[
                { verb: 'Copy', onAct: () => void copyText(lines().code) },
              ]}
            />
          )}
        </For>
      </Sheet>
    </Show>
  )
}
