// The keys that apps keep for themselves, an app each, beside the ones every
// app shares.
import type { JSX } from '@solidjs/web'
import { createMemo, createSignal, For, Show } from 'solid-js'
import type { Known } from '../data/credential-actions'
import type { Credential } from '@oore/client/models'
import { byApp, isShared } from '../data/credentials'
import { Empty, Page, Search, Section, Tabs } from '../kit'
import { CredentialRow } from './credential-row'
import { useTabParam } from './screen-helpers'

function InApps(props: {
  known: Known
  keys: ReadonlyArray<Credential>
  /** Where an app has them. */
  open: (projectId: string) => string
}) {
  const [words, setWords] = createSignal('')
  const apps = createMemo(() => byApp(props.keys, words()))
  return (
    <>
      <Search
        label="Find a key or an app"
        value={words()}
        onChange={setWords}
      />
      <Show when={props.known.came() && apps().length === 0}>
        <Empty
          title={words() ? 'Nothing matches' : 'No app keeps keys of its own'}
        />
      </Show>
      <For each={apps()} keyed={(each) => each.app.id}>
        {(each) => (
          <Section
            title={each().app.name}
            all={{
              title: 'Open',
              href: props.open(each().app.id),
            }}
          >
            <For each={each().keys} keyed={(key) => key.id}>
              {(key) => (
                <CredentialRow
                  credential={key()}
                  known={props.known}
                  projectId={undefined}
                />
              )}
            </For>
          </Section>
        )}
      </For>
    </>
  )
}

/** One kind of key on a page of its own: shared, and in each app. */
export function KeysPage(props: {
  title: string
  known: Known
  /** Which of the stored keys the page is about. */
  of: (key: Credential) => boolean
  open: (projectId: string) => string
  shared: () => JSX.Element
}) {
  const [tab, setTab] = useTabParam(['shared', 'apps'], 'shared')
  const keys = createMemo(() => props.known.all().filter(props.of))
  const kept = () => keys().filter((each) => !isShared(each)).length
  return (
    <Page title={props.title}>
      <Tabs
        label={props.title}
        value={tab()}
        onChange={setTab}
        tabs={[
          {
            id: 'shared',
            title: 'Shared',
            count: keys().length - kept(),
            body: () => props.shared(),
          },
          {
            id: 'apps',
            title: 'In apps',
            count: kept(),
            body: () => (
              <InApps known={props.known} keys={keys()} open={props.open} />
            ),
          },
        ]}
      />
    </Page>
  )
}
