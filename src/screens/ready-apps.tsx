// The newest build of each app, one press from a phone. Home leads with it
// for a person with an app or a few.
import type { Build, Project } from '@oore/client/models'
import { For, Show } from 'solid-js'
import { appOf } from '../data/builds'
import { links } from '../data/links'
import { versionOf } from '../data/tester-build'
import { since } from '../data/time'
import { useReady } from '../data/use-ready'
import { Mono, Row, Section } from '../kit'
import { InstallButton } from './install-button'

export function ReadyApps(props: {
  apps: ReadonlyArray<Project>
  builds: ReadonlyArray<Build>
}) {
  const ready = useReady(
    () => props.apps,
    () => props.builds,
  )
  return (
    <Show when={ready().length > 0}>
      <Section title="Ready to install">
        <For each={ready()} keyed={(each) => each.key}>
          {(each) => (
            <Row
              app={appOf(each().build)}
              title={
                <>
                  {appOf(each().build).name}{' '}
                  <Mono>#{each().build.build_number}</Mono>
                </>
              }
              meta={[
                each().on,
                versionOf(each().build),
                since(each().build.finished_at ?? each().build.updated_at),
              ]
                .filter(Boolean)
                .join(' · ')}
              href={links.build(each().build.id)}
            >
              <InstallButton file={each().file} />
            </Row>
          )}
        </For>
      </Section>
    </Show>
  )
}
