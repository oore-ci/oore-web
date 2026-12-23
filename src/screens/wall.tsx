// The office wall: what Home says, large enough to read across a room,
// with nothing to press. It follows the live stream like every page does.
import { For, onSettled, Show } from 'solid-js'
import { stayAwake } from '../data/awake'
import { leading } from '../data/needs'
import { since } from '../data/time'
import { useDay } from '../data/use-day'
import { Columns, Empty, Page, Row, Runs, Section, Strip } from '../kit'
import { BuildRow } from './build-row'
import { useGlance } from './glance'
import { ReleaseRow } from './release-row'

/** What fits on one screen without scrolling. */
const NEEDS = 5
const BUILDS = 3
const RELEASES = 2

/** What did not fit is counted, so nobody thinks this is all. */
function Rest(props: { count: number }) {
  return (
    <Show when={props.count > 0}>
      <Row title={`${props.count} more`} />
    </Show>
  )
}

export default function Wall() {
  const glance = useGlance()
  const day = useDay()
  onSettled(stayAwake)
  const title = () => {
    const count = glance.needs().length
    if (count === 0) return 'All good'
    return `${count} ${count === 1 ? 'needs' : 'need'} someone`
  }
  const quiet = () =>
    glance.needs().length +
      glance.moving().length +
      glance.releases().length ===
    0
  return (
    <Page title={title()} name="Wall" meta={glance.line()}>
      <Show when={day.builds().length > 0}>
        <Section title="Last 24 hours">
          <Runs>
            <Strip wide label={day.line()} marks={day.marks()} />
          </Runs>
        </Section>
      </Show>
      <Columns side={<Under glance={glance} />}>
        <Show when={glance.needs().length > 0}>
          <Section title="Needs someone" count={glance.needs().length}>
            <For
              each={leading(glance.needs(), NEEDS)}
              keyed={(need) => need.key}
            >
              {(need) => (
                <Row
                  state={need().mark ?? need().is}
                  app={need().app}
                  title={need().title}
                  meta={need().meta}
                  href={need().href}
                  when={need().at ? since(need().at ?? 0) : undefined}
                />
              )}
            </For>
            <Rest
              count={
                glance.needs().length - leading(glance.needs(), NEEDS).length
              }
            />
          </Section>
        </Show>
      </Columns>
      <Show when={quiet()}>
        <Empty title="Nothing is building" />
      </Show>
    </Page>
  )
}

function Under(props: { glance: ReturnType<typeof useGlance> }) {
  return (
    <>
      <Show when={props.glance.moving().length > 0}>
        <Section title="Building" count={props.glance.moving().length}>
          <For
            each={props.glance.moving().slice(0, BUILDS)}
            keyed={(build) => build.id}
          >
            {(build) => <BuildRow build={build()} />}
          </For>
          <Rest count={props.glance.moving().length - BUILDS} />
        </Section>
      </Show>
      <Show when={props.glance.releases().length > 0}>
        <Section
          title="On the way to the stores"
          count={props.glance.releases().length}
        >
          <For
            each={props.glance.releases().slice(0, RELEASES)}
            keyed={(release) => release.id}
          >
            {(release) => <ReleaseRow release={release()} by="app" />}
          </For>
          <Rest count={props.glance.releases().length - RELEASES} />
        </Section>
      </Show>
    </>
  )
}
