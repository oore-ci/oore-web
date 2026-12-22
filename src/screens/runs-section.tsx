// A pipeline's last runs drawn as a strip, and the last one that passed.
import type { Build } from '@oore/client/models'
import { useLocation } from '@solidjs/router'
import { createMemo, Show } from 'solid-js'
import { links } from '../data/links'
import { runMarks } from '../data/strips'
import { nowSeconds, since } from '../data/time'
import { lastPassed } from '../data/use-neighbours'
import { Row, Section, Strip } from '../kit'

export function RunsSection(props: {
  /** Newest first. */
  runs: ReadonlyArray<Build>
  most: number
}) {
  const location = useLocation()
  const marks = createMemo(() =>
    runMarks(props.runs, nowSeconds(), props.most).map((mark) => ({
      ...mark,
      href: mark.href && links.beside(location.pathname, mark.href),
    })),
  )
  const failed = () => marks().filter((mark) => mark.is === 'bad').length
  /** The newest one that passed, where the newest of all did not. */
  const passed = createMemo(() =>
    props.runs[0]?.status === 'succeeded'
      ? undefined
      : lastPassed(props.runs.slice(1))?.build,
  )
  const ended = (build: Build) => build.finished_at ?? build.updated_at
  return (
    <Show when={props.runs.length > 1}>
      <Section title={`Last ${marks().length} builds`}>
        <Strip
          wide
          label={failed() ? `${failed()} failed` : 'None failed'}
          marks={marks()}
        />
        <Show when={passed()}>
          {(build) => (
            <Row
              state="ok"
              title={`Last passed #${build().build_number}`}
              href={links.beside(location.pathname, links.build(build().id))}
              when={since(ended(build()))}
            />
          )}
        </Show>
      </Section>
    </Show>
  )
}
