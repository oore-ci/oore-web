// What people did lately, a sentence each: who, which app, which build.
import type { Build } from '@oore/client/models'
import { createMemo, For } from 'solid-js'
import { news } from '../data/board'
import { appOf } from '../data/builds'
import { links } from '../data/links'
import { since } from '../data/time'
import { Cover, Row, Section } from '../kit'

function Said(props: { build: Build }) {
  const said = createMemo(() => news(props.build))
  const how = () => [said().how, props.build.commit_title].filter(Boolean)
  return (
    <Row
      by={said().by}
      title={
        <>
          {said().did} <Cover app={appOf(props.build)} size="s" /> #
          {props.build.build_number} {how().join(' · ')}
        </>
      }
      href={links.build(props.build.id)}
      when={since(said().at)}
    />
  )
}

export function Latest(props: { builds: ReadonlyArray<Build> }) {
  return (
    <Section title="Latest" all={{ title: 'All builds', href: links.builds() }}>
      <For each={props.builds} keyed={(build) => build.id}>
        {(build) => <Said build={build()} />}
      </For>
    </Section>
  )
}
