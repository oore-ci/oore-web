// A release on its way, as Home and an app list it: where it stands, how far
// it has come, what happens next, and what can be done about it.
import type { Release } from '@oore/client/models'
import { createMemo, Loading, Show } from 'solid-js'
import { links } from '../data/links'
import {
  cardNote,
  destination,
  reaches,
  releaseDial,
  standsSince,
  stateLabel,
  stopsOf,
  versionLabel,
} from '../data/releases'
import { nowSeconds } from '../data/time'
import { ActButton, Menu, Stage } from '../kit'
import type { useReleaseActs } from './release-acts'

export function ReleaseStage(props: {
  release: Release
  /** Its version names it where the page is already about one app. */
  app?: boolean
  acts?: ReturnType<typeof useReleaseActs>
}) {
  // A draft has no share yet, so its steps are drawn in place of one.
  const staged = () => reaches(props.release)
  const stops = createMemo(() => stopsOf(props.release, nowSeconds()))
  const where = () => destination(props.release)
  const version = () => versionLabel(props.release)
  // While it opens up by itself, stopping it is what a hand is for.
  const lead = () => {
    const { acts, release } = props
    const beside = acts?.beside(release)
    const next = acts?.lead(release)
    return release.state === 'rolling' ? (beside ?? next) : next
  }
  /** Everything that is not on the button. */
  const rest = () => {
    const { acts, release } = props
    if (!acts) return []
    const other = [acts.lead(release), acts.beside(release)].filter(
      (act) => act !== undefined && act.verb !== lead()?.verb,
    )
    return [
      ...other.flatMap((act) =>
        act ? [{ title: act.verb, onAct: () => act.onAct?.() }] : [],
      ),
      ...acts.rest(release),
    ]
  }
  return (
    <Stage
      title={
        props.app === false
          ? version()
          : (props.release.project_name ?? version())
      }
      href={links.release(props.release.id)}
      meta={props.app === false ? where() : `${where()} · ${version()}`}
      badge={{
        is: releaseDial(props.release, nowSeconds()),
        text: stateLabel(props.release, nowSeconds()),
      }}
      end={standsSince(props.release, nowSeconds())}
      share={staged() ? props.release.rollout_fraction : undefined}
      stops={staged() ? undefined : stops()}
      note={cardNote(
        props.release,
        nowSeconds(),
        props.acts?.frozen(props.release),
      )}
    >
      <Show when={lead()}>{(act) => <ActButton act={act()} />}</Show>
      <Show when={rest().length > 0}>
        <Loading>
          <Menu items={rest()} />
        </Loading>
      </Show>
    </Stage>
  )
}
