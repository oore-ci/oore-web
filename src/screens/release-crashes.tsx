// A release's crash rates. There are two, and they are not the same number:
// this version on its latest day, which Oore halts a rollout by, and the
// whole app over 28 days, which Google counts against it.
import type { Release } from '@oore/client/models'
import { createMemo, For, Show } from 'solid-js'
import { answer } from '../data/answer'
import { readings, versionBeside, vitalsOf } from '../data/health'
import { links } from '../data/links'
import { APP_STORE } from '../data/path'
import { crashShare, isStaged, percent } from '../data/releases'
import { useVitals } from '../data/use-vitals'
import { ofRelease } from '../data/version-use'
import { Meter, Row, Section } from '../kit'
import { HealthBeside } from './app-health'
import { useCounted } from './version-use'

/** This version's own rate, or that nobody knows it yet. */
export function VersionCrashes(props: { release: Release }) {
  const label = () =>
    `${props.release.version_name ?? 'This version'}, latest day`
  return (
    <Show
      when={crashShare(props.release)}
      fallback={<Row title={label()} end={{ text: 'No crash data yet' }} />}
    >
      {(crashes) => (
        <Meter
          label={label()}
          share={crashes().share}
          text={percent(crashes().rate)}
          limit={crashes().limitAt}
          end={
            crashes().limit === undefined
              ? undefined
              : `halts at ${percent(crashes().limit ?? 0)}`
          }
          bad={crashes().over}
        />
      )}
    </Show>
  )
}

const WHOLE = new Map([
  ['crash_rate', 'Whole app, 28 days'],
  ['anr_rate', 'ANRs, 28 days'],
])

function PlayCrashes(props: { release: Release }) {
  const vitals = useVitals()
  // The page does not wait for what stands beside it.
  const app = createMemo(() => {
    const all = vitalsOf(
      vitals.isSuccess ? (answer(vitals)?.apps ?? []) : [],
      props.release.project_id,
      'google_play',
    )
    const id = props.release.package_name
    return all.find((each) => each.app_identifier === id) ?? all[0]
  })
  const whole = createMemo(() => {
    const known = app()
    return known
      ? readings(known).filter((reading) => WHOLE.has(reading.kind))
      : []
  })
  const counted = useCounted(() => props.release.project_id)
  /** Where Crashlytics has this version, the page compares it already. */
  const compared = createMemo(() =>
    ofRelease({ stores: counted() }, props.release)
      ? []
      : (versionBeside(app()?.versions, props.release.version_code) ?? []),
  )
  const own = () => isStaged(props.release) || props.release.crash_rate != null
  return (
    <Show when={own() || whole().length > 0 || compared().length > 0}>
      <Section
        title="Crashes"
        all={{
          title: 'Open',
          href: links.appHealth(props.release.project_id),
        }}
      >
        <Show when={own()}>
          <VersionCrashes release={props.release} />
        </Show>
        <For each={whole()} keyed={(reading) => reading.kind}>
          {(reading) => (
            <Meter
              label={WHOLE.get(reading().kind) ?? ''}
              share={reading().share}
              text={reading().text}
              limit={reading().limitAt}
              end={reading().limit && `Google's limit ${reading().limit}`}
              bad={reading().over}
            />
          )}
        </For>
        <For each={compared()} keyed={(line) => line.code}>
          {(line) => (
            <Row
              title={`${line().name}, 7 days`}
              meta={line().people && `${line().people} of people`}
              number={line().crashes}
            />
          )}
        </For>
      </Section>
    </Show>
  )
}

export function ReleaseHealth(props: { release: Release }) {
  return (
    <Show
      when={props.release.store === 'google_play'}
      fallback={
        // Apple measures the App Store version, not a TestFlight build.
        <Show when={props.release.track === APP_STORE}>
          <HealthBeside
            projectId={props.release.project_id}
            store={props.release.store}
          />
        </Show>
      }
    >
      <PlayCrashes release={props.release} />
    </Show>
  )
}
