// A release's crash rate against the rate that halts it.
import type { Release } from '@oore/client/models'
import { Show } from 'solid-js'
import { crashShare, percent } from '../data/releases'
import { Meter } from '../kit'

export function CrashMeter(props: { release: Release }) {
  return (
    <Show when={crashShare(props.release)}>
      {(crashes) => (
        <Meter
          label="Crash rate"
          share={crashes().share}
          text={percent(crashes().rate)}
          limit={crashes().limitAt}
          end={
            crashes().limit === undefined
              ? undefined
              : `limit ${percent(crashes().limit ?? 0)}`
          }
          bad={crashes().over}
        />
      )}
    </Show>
  )
}
