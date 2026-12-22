// Releases that have not reached everyone, a row each, with how far each
// one is drawn as a line. Home and the Releases page both list them.
import type { Release } from '@oore/client/models'
import { For, Show } from 'solid-js'
import { links } from '../data/links'
import { movingLine, percent, releaseState } from '../data/releases'
import { nowSeconds } from '../data/time'
import { Bad, Meter, Row } from '../kit'

function MovingRow(props: { release: Release }) {
  const line = () => movingLine(props.release, nowSeconds())
  return (
    <Row
      state={releaseState(props.release)}
      title={props.release.project_name ?? 'App'}
      meta={line().meta}
      href={links.release(props.release.id)}
    >
      <Show when={line().said}>
        {(said) => (
          <Show when={line().bad} fallback={said()}>
            <Bad>{said()}</Bad>
          </Show>
        )}
      </Show>
      <Show when={line().share !== undefined}>
        <Meter
          label="Rolled out"
          share={line().share ?? 0}
          text={percent(line().share ?? 0)}
          bad={line().bad}
        />
      </Show>
    </Row>
  )
}

export function MovingReleases(props: { releases: ReadonlyArray<Release> }) {
  return (
    <For each={props.releases} keyed={(release) => release.id}>
      {(release) => <MovingRow release={release()} />}
    </For>
  )
}
