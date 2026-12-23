// Every app: the ones that build, with how they are doing, and under them
// the names of those that never did.
import type { Build } from '@oore/client/models'
import { createMemo, createSignal, For, Show } from 'solid-js'
import type { AppLine } from '../data/apps'
import { buildState, buildTitle, listState, outcome } from '../data/builds'
import { links } from '../data/links'
import { byApp, runMarks, runsLine } from '../data/strips'
import { nowSeconds, since } from '../data/time'
import { Bad, Row, Section, Strip } from '../kit'

/** The runs one app's strip shows. */
const RUNS = 30
/** This many apps without a build are simply listed. */
const FEW = 6
const NONE: ReadonlyArray<Build> = []

function Latest(props: { build: Build }) {
  const failed = () =>
    buildState(props.build.status) === 'bad'
      ? outcome(props.build, nowSeconds()).bad
      : undefined
  return (
    <Show when={failed()} fallback={buildTitle(props.build)}>
      {(how) => (
        <Bad>
          #{props.build.build_number} {how().toLowerCase()}
        </Bad>
      )}
    </Show>
  )
}

function Building(props: { app: AppLine; builds: ReadonlyArray<Build> }) {
  const app = () => props.app.project
  /** Stands for the build the row names, or for the last that ended. */
  const mark = () => {
    const { latest, status } = props.app
    if (latest) return listState(latest)
    return status ? buildState(status) : 'none'
  }
  const marks = createMemo(() => runMarks(props.builds, nowSeconds(), RUNS))
  return (
    <Row
      app={{ id: app().id, name: app().name }}
      state={mark()}
      title={app().name}
      meta={
        <Show when={props.app.latest}>
          {(latest) => <Latest build={latest()} />}
        </Show>
      }
      href={links.app(app().id)}
      drawing={<Strip label={runsLine(props.builds, RUNS)} marks={marks()} />}
      end={{ text: app().live_version ?? '' }}
      when={app().last_build_at ? since(app().last_build_at ?? 0) : undefined}
    />
  )
}

export function AppRows(props: {
  apps: ReadonlyArray<AppLine>
  /** Recent builds of every app, newest first. */
  builds: ReadonlyArray<Build>
}) {
  const runs = createMemo(() => byApp(props.builds))
  const built = () => props.apps.filter((app) => app.project.last_build_at)
  const rest = () => props.apps.filter((app) => !app.project.last_build_at)
  /** Apps nobody built stay out of the way of the ones that ship. */
  const [open, setOpen] = createSignal(false)
  const folds = () => built().length > 0 && rest().length > FEW
  return (
    <>
      <Show when={built().length > 0}>
        <Section title="Building" count={built().length}>
          <For each={built()} keyed={(app) => app.project.id}>
            {(app) => (
              <Building
                app={app()}
                builds={runs().get(app().project.id) ?? NONE}
              />
            )}
          </For>
        </Section>
      </Show>
      <Show when={rest().length > 0}>
        <Section
          title="No builds yet"
          count={rest().length}
          tiled
          action={
            folds()
              ? {
                  verb: open() ? 'Hide' : 'Show',
                  onAct: () => setOpen((now) => !now),
                }
              : undefined
          }
        >
          <For
            each={open() || !folds() ? rest() : []}
            keyed={(app) => app.project.id}
          >
            {(app) => (
              <Row
                app={{ id: app().project.id, name: app().project.name }}
                title={app().project.name}
                href={links.app(app().project.id)}
              />
            )}
          </For>
        </Section>
      </Show>
    </>
  )
}
