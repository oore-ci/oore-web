// The office wall: what Home says, large enough to read across a room,
// with nothing to press. It follows the live stream like every page does.
import { createMemo, For, onSettled, Show } from 'solid-js'
import { stayAwake } from '../data/awake'
import { releaseState } from '../data/releases'
import { useDay } from '../data/use-day'
import { Columns, Empty, Page, Row, Runs, Section, Strip } from '../kit'
import { BuildRow } from './build-row'
import { useGlance } from './glance'
import { NeedRows } from './need-rows'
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
    const count = glance.count()
    // What nobody could read is never called good.
    if (count === 0)
      return glance.unknown() ? 'Not everything loaded' : 'All good'
    return `${count} ${count === 1 ? 'needs' : 'need'} someone`
  }
  const quiet = () =>
    day.builds().length +
      glance.needs().length +
      glance.moving().length +
      glance.releases().length ===
    0
  return (
    <Page title={title()} name="Wall" meta={glance.line()}>
      <Columns side={<Under glance={glance} />}>
        <Show when={glance.needs().length > 0}>
          <Section title="Needs someone" count={glance.count() || undefined}>
            <NeedRows wall needs={glance.needs().slice(0, NEEDS)} />
            <Rest count={glance.needs().length - NEEDS} />
          </Section>
        </Show>
        <Show when={day.builds().length > 0}>
          <Section title="Last 24 hours">
            <Runs>
              <Strip wide label={day.line()} marks={day.marks()} />
            </Runs>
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
  // One that stopped already stands under what needs someone.
  const going = createMemo(() =>
    props.glance
      .releases()
      .filter((release) => releaseState(release) !== 'bad'),
  )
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
      <Show when={going().length > 0}>
        <Section title="On the way to the stores" count={going().length}>
          <For
            each={going().slice(0, RELEASES)}
            keyed={(release) => release.id}
          >
            {(release) => <ReleaseRow release={release()} by="app" />}
          </For>
          <Rest count={going().length - RELEASES} />
        </Section>
      </Show>
    </>
  )
}
