// What stands in each store now, for the column beside an app or a build.
import type { Release } from '@oore/client/models'
import { useLocation } from '@solidjs/router'
import { createMemo, For, Show } from 'solid-js'
import { links } from '../data/links'
import { lanesOf, placeOf } from '../data/releases'
import { nowSeconds } from '../data/time'
import { Row, Section } from '../kit'

export function InStores(props: {
  releases: ReadonlyArray<Release>
  /** The build these are beside: its own versions say so. */
  buildId?: string
}) {
  const location = useLocation()
  const stops = createMemo(() =>
    lanesOf(props.releases, nowSeconds()).flatMap((lane) => lane.stops),
  )
  return (
    <Show when={stops().length > 0}>
      <Section title="In the stores now">
        <For each={stops()} keyed={(stop) => stop.id}>
          {(stop) => (
            <Row
              state={stop().state}
              share={stop().share}
              title={stop().release.version_name ?? 'Unversioned'}
              meta={
                props.buildId && stop().release.build_id === props.buildId
                  ? `${placeOf(stop().release)}, this build`
                  : placeOf(stop().release)
              }
              href={links.beside(location.pathname, links.release(stop().id))}
              end={{ text: stop().said, bad: stop().bad }}
            />
          )}
        </For>
      </Section>
    </Show>
  )
}
