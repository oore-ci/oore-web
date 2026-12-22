// The office wall: what Home says, large enough to read across a room, with
// nothing to press. It follows the live stream like every page does.
import { For, onSettled, Show } from 'solid-js'
import { stayAwake } from '../data/awake'
import { leading } from '../data/needs'
import { since } from '../data/time'
import { Page, Row, Section } from '../kit'
import { useGlance } from './home'
import { NowBoard } from './now-board'
import { ReleaseRow } from './release-row'

/** What fits on one screen without scrolling. */
const NEEDS = 5
const RELEASES = 5

export default function Wall() {
  const glance = useGlance()
  onSettled(stayAwake)
  const title = () => {
    const count = glance.needs().length
    if (count === 0) return 'All good'
    return `${count} ${count === 1 ? 'needs' : 'need'} someone`
  }
  return (
    <Page
      title={title()}
      name="Wall"
      meta={glance.line()}
      even
      board={
        <NowBoard
          builds={glance.moving()}
          known={glance.known()}
          day={glance.day}
        />
      }
      side={
        <Show when={glance.releases().length > 0}>
          <Section title="In the stores" count={glance.releases().length}>
            <For
              each={glance.releases().slice(0, RELEASES)}
              keyed={(release) => release.id}
            >
              {(release) => <ReleaseRow release={release()} by="app" />}
            </For>
          </Section>
        </Show>
      }
    >
      <Show when={glance.needs().length > 0}>
        <Section title="Needs someone" count={glance.needs().length}>
          <For each={leading(glance.needs(), NEEDS)} keyed={(need) => need.key}>
            {(need) => (
              <Row
                state={need().is}
                app={need().app}
                title={need().title}
                meta={need().meta}
                href={need().href}
                when={need().at ? since(need().at ?? 0) : undefined}
              />
            )}
          </For>
        </Section>
      </Show>
    </Page>
  )
}
