// One release as a row: a dial that fills with the people who have it, the
// version, and how it stands. On an app's own page its place is the path's
// name for where it is.
import type { Release } from '@oore/client/models'
import { createMemo, Show } from 'solid-js'
import type { JSX } from '@solidjs/web'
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

export function ReleaseRow(props: {
  release: Release
  /** What the row is named by; the rest goes under it. */
  by: 'app' | 'version'
  /** Where it stands, in the words of the app's path. */
  place?: string
  /** A newer version took its place on the same track. */
  replaced?: boolean
  /** It is live while a newer version is on its way. */
  beside?: boolean
  /** How long ago it last moved, where the list is about time. */
  dated?: boolean
  /** The app's releases are frozen. */
  frozen?: boolean
  /** What stands in place of a button: "Waiting for approval". */
  says?: string
  children?: JSX.Element
}) {
  const line = createMemo(() =>
    releaseLine(props.release, nowSeconds(), {
      place: props.place ?? shortDestination(props.release),
      replaced: props.replaced,
      beside: props.beside,
      frozen: props.frozen,
    }),
  )
  const title = () => {
    const version = versionLabel(props.release)
    return props.by === 'app'
      ? `${props.release.project_name ?? 'App'} ${version}`
      : version
  }
  return (
    <Row
      state={
        line().said === 'Replaced'
          ? 'skip'
          : releaseDial(props.release, nowSeconds())
      }
      share={props.release.rollout_fraction}
      app={props.by === 'app' ? appOf(props.release) : undefined}
      title={title()}
      meta={
        <>
          <Show when={line().bad} fallback={line().said}>
            <Bad>{line().said}</Bad>
          </Show>
          <Show when={line().place}>{(place) => <> · {place()}</>}</Show>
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
      lined={props.dated}
      number={
        line().share === undefined ? undefined : percent(line().share ?? 0)
      }
      end={props.says ? { text: props.says } : undefined}
      at={props.dated ? props.release.updated_at : undefined}
    >
      {props.children}
    </Row>
  )
}
