// Every key that is stored: the ones all apps share, and what each app keeps
// for itself.
import { createMemo, createSignal, For, Show } from 'solid-js'
import { useCredentials, type Known } from '../data/credential-actions'
import { byApp, isShared } from '../data/credentials'
import { links } from '../data/links'
import { Empty, Page, Search, Section, Tabs } from '../kit'
import { Accounts } from './accounts'
import { CredentialRow } from './credential-row'
import { useTabParam } from './screen-helpers'
import { Secrets } from './secrets'

function InApps(props: { known: Known }) {
  const [words, setWords] = createSignal('')
  const apps = createMemo(() => byApp(props.known.all(), words()))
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
              href: links.appCredentials(each().app.id),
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

export default function StoreKeys() {
  const known = useCredentials(() => undefined)
  const [tab, setTab] = useTabParam(['shared', 'apps'], 'shared')
  const kept = () => known.all().filter((each) => !isShared(each)).length
  return (
    <Page title="Secrets and credentials">
      <Tabs
        label="Secrets and credentials"
        value={tab()}
        onChange={setTab}
        tabs={[
          {
            id: 'shared',
            title: 'Shared',
            count: known.all().length - kept(),
            body: () => (
              <>
                <Accounts known={known} />
                <Secrets scope="instance" known={known} />
              </>
            ),
          },
          {
            id: 'apps',
            title: 'In apps',
            count: kept(),
            body: () => <InApps known={known} />,
          },
        ]}
      />
    </Page>
  )
}
