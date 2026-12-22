// The office wall: what Home says, large enough to read across a room, with
// nothing to press. It follows the live stream like every page does.
import { For, onSettled, Show } from 'solid-js'
import { stayAwake } from '../data/awake'
import { leading } from '../data/needs'
import { Page, Row, Section, Strip } from '../kit'
import { MovingBuilds, useGlance } from './home'
import { MovingReleases } from './moving-releases'

/** What fits on one screen without scrolling. */
const NEEDS = 3
const MOVING = 5
const RELEASES = 5

export default function Wall() {
  const glance = useGlance()
  onSettled(stayAwake)
  return (
    <Page
      title={glance.line()}
      name="Wall"
      strip={
        <Strip wide label={glance.day.line()} marks={glance.day.marks()} />
      }
    >
      <Show when={glance.needs().length > 0}>
        <Section title="Needs someone" count={glance.needs().length}>
          <For each={leading(glance.needs(), NEEDS)} keyed={(need) => need.key}>
            {(need) => (
              <Row
                state={need().is}
                title={need().title}
                meta={need().meta}
                href={need().href}
              />
            )}
          </For>
        </Section>
      </Show>
      <Show when={glance.moving().length > 0}>
        <Section title="In progress" count={glance.moving().length}>
          <MovingBuilds
            builds={glance.moving().slice(0, MOVING)}
            known={glance.known()}
          />
        </Section>
      </Show>
      <Show when={glance.releases().length > 0}>
        <Section title="In the stores" count={glance.releases().length}>
          <MovingReleases releases={glance.releases().slice(0, RELEASES)} />
        </Section>
      </Show>
    </Page>
  )
}
