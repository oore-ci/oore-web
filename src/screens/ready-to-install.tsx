// The newest build of an app that phones can install, a row for each kind of
// phone.
import type { Artifact, Build } from '@oore/client/models'
import { createMemo, For, Show } from 'solid-js'
import { fileSize } from '../data/files'
import { installs } from '../data/installs'
import { links } from '../data/links'
import { nowSeconds, since } from '../data/time'
import { useBuildFiles } from '../data/use-tester-builds'
import { Row, Section } from '../kit'
import { InstallButton } from './install-button'

/** Builds looked through: an app often builds each platform on its own. */
const LOOKED = 6

const PHONES = [
  { kind: 'apk', title: 'Android' },
  { kind: 'ipa', title: 'iOS' },
]

export function ReadyToInstall(props: { builds: ReadonlyArray<Build> }) {
  const good = createMemo(() =>
    props.builds
      .filter((build) => build.status === 'succeeded')
      .slice(0, LOOKED),
  )
  // Their files are asked for once the builds are here.
  return (
    <Show when={good().length > 0}>
      <Newest good={good()} />
    </Show>
  )
}

function Newest(props: { good: ReadonlyArray<Build> }) {
  const filesOf = useBuildFiles(() => props.good)
  const ready = createMemo(() =>
    PHONES.flatMap(({ kind, title }) => {
      for (const build of props.good) {
        const file = filesOf(build.id).find(
          (each: Artifact) =>
            each.artifact_type === kind && installs(each, nowSeconds()),
        )
        if (file) return [{ title, file, build }]
      }
      return []
    }),
  )
  return (
    <Show when={ready().length > 0}>
      <Section title="Ready to install">
        <For each={ready()} keyed={(each) => each.title}>
          {(each) => (
            <Row
              title={each().title}
              meta={[
                each().file.name,
                each().file.file_size && fileSize(each().file.file_size ?? 0),
                since(each().file.created_at),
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
