// What an app still needs before a build of it can reach a store. The list
// goes away with the first release.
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
    title: 'targets, android',
    code: 'publish:\n  play:\n    track: internal',
  },
  {
    title: 'targets, ios',
    code: 'publish:\n  app_store:\n    destination: testflight',
  },
]

export function PublishSteps(props: { projectId: string }) {
  const navigate = useNavigate()
  const path = () => ({ project_id: props.projectId })
  const stores = useQuery(() =>
    optional(getProjectStoresOptions({ client: client(), path: path() })),
  )
  const keys = useQuery(() =>
    optional(listProjectCredentialsOptions({ client: client(), path: path() })),
  )
  const signs = () => (answer(keys)?.credentials ?? []).some(isSigning)
  const connected = () =>
    Boolean(answer(stores)?.app_store ?? answer(stores)?.google_play)
  const [shown, setShown] = createSignal(false)
  return (
    <Show when={answer(stores) && answer(keys)}>
      <Section title="Publish to a store">
        <Row
          state={signs() ? 'ok' : 'wait'}
          title="Signing files"
          meta={signs() ? undefined : 'Android keystore or iOS certificate'}
        >
          <Show when={!signs()}>
            <Button
              onClick={() => navigate(links.appCredentials(props.projectId))}
            >
              Add
            </Button>
          </Show>
        </Row>
        <Row
          state={connected() ? 'ok' : 'wait'}
          title="Store account"
          meta={connected() ? undefined : 'App Store or Google Play'}
        >
          <Show when={!connected()}>
            <Button onClick={() => navigate(links.appStores(props.projectId))}>
              Connect
            </Button>
          </Show>
        </Row>
        <Row
          state="wait"
          title="Publish step"
          meta="A few lines in the workflow file"
        >
          <Button onClick={() => setShown(true)}>Show lines</Button>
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
        <For each={LINES}>
          {(lines) => (
            <Callout
              is="none"
              title={`Under ${lines.title}`}
              code={lines.code}
              acts={[{ verb: 'Copy', onAct: () => void copyText(lines.code) }]}
            />
          )}
        </For>
      </Sheet>
    </Show>
  )
}
