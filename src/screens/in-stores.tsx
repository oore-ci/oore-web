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
  /** What this build brought to a store before a newer one took its place. */
  const before = createMemo(() =>
    props.releases.filter(
      (release) =>
        props.buildId === release.build_id &&
        !stops().some((stop) => stop.id === release.id),
    ),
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
              href={links.beside(location, links.release(stop().id))}
              end={{ text: stop().said, bad: stop().bad }}
            />
          )}
        </For>
        <For each={before()} keyed={(release) => release.id}>
          {(release) => (
            <Row
              state="skip"
              title={release().version_name ?? 'Unversioned'}
              meta={`${placeOf(release())}, this build`}
              href={links.beside(location, links.release(release().id))}
              end={{ text: 'Replaced' }}
            />
          )}
        </For>
      </Section>
    </Show>
  )
}
