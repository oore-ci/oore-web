// One release as a row: a dial that fills with the people who have it, the
// version, and how it stands. A list of one app names it by its track.
import type { Release } from '@oore/client/models'
import { createMemo, Show } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { links } from '../data/links'
import {
  destination,
  percent,
  releaseDial,
  releaseLine,
  versionLabel,
} from '../data/releases'
import { nowSeconds, since } from '../data/time'
import { Bad, Row } from '../kit'

export function ReleaseRow(props: {
  release: Release
  /** What the row is named by; the rest goes under it. */
  by: 'app' | 'version' | 'store'
  /** How long ago it last moved, where the list is about time. */
  dated?: boolean
  children?: JSX.Element
}) {
  const line = createMemo(() =>
    releaseLine(props.release, nowSeconds(), props.by !== 'store'),
  )
  const title = () => {
    if (props.by === 'store') return destination(props.release)
    const version = versionLabel(props.release)
    return props.by === 'app'
      ? `${props.release.project_name ?? 'App'} ${version}`
      : version
  }
  return (
    <Row
      state={releaseDial(props.release)}
      share={props.release.rollout_fraction}
      large
      app={
        props.by === 'app'
          ? {
              id: props.release.project_id,
              name: props.release.project_name ?? 'App',
            }
          : undefined
      }
      title={title()}
      meta={
        <>
          <Show when={line().said}>
            {(said) => (
              <>
                <Show when={line().bad} fallback={said()}>
                  <Bad>{said()}</Bad>
                </Show>
                {' · '}
              </>
            )}
          </Show>
          {line().rest}
        </>
      }
      href={links.release(props.release.id)}
      number={
        line().share === undefined ? undefined : percent(line().share ?? 0)
      }
      when={props.dated ? since(props.release.updated_at) : undefined}
    >
      {props.children}
    </Row>
  )
}
