// One release as a row on the office wall: a dial that fills with the people
// who have it, the version, and how it stands.
import type { Release } from '@oore/client/models'
import { createMemo, Show } from 'solid-js'
import { links } from '../data/links'
import {
  appOf,
  percent,
  releaseDial,
  releaseLine,
  shortDestination,
  versionLabel,
} from '../data/releases'
import { nowSeconds } from '../data/time'
import { Bad, Row } from '../kit'

export function ReleaseRow(props: { release: Release }) {
  const line = createMemo(() => releaseLine(props.release, nowSeconds()))
  return (
    <Row
      state={releaseDial(props.release, nowSeconds())}
      share={props.release.rollout_fraction}
      app={appOf(props.release)}
      title={`${props.release.project_name ?? 'App'} ${versionLabel(props.release)}`}
      meta={
        <>
          <Show when={line().bad} fallback={line().said}>
            <Bad>{line().said}</Bad>
          </Show>
          {` · ${shortDestination(props.release)}`}
          <Show when={line().fact}>
            {(fact) => (
              <>
                {' · '}
                <Show when={line().over} fallback={fact()}>
                  <Bad>{fact()}</Bad>
                </Show>
              </>
            )}
          </Show>
        </>
      }
      href={links.release(props.release.id)}
      number={
        line().share === undefined ? undefined : percent(line().share ?? 0)
      }
    />
  )
}
