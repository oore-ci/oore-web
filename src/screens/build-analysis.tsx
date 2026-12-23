// What `dart analyze` found in a build, the worst first.
import type { BuildAnalysisResponse } from '@oore/client/models'
import { createSignal, For, Show } from 'solid-js'
import { analysisLine, severityState } from '../data/build-quality'
import { Mono, Row, Section, type Act } from '../kit'

const FIRST = 5

export function Analysis(props: {
  found: BuildAnalysisResponse | null | undefined
}) {
  const [every, setEvery] = createSignal(false)
  const all = () => props.found?.analysis?.diagnostics ?? []
  const shown = () => (every() ? all() : all().slice(0, FIRST))
  const rest = (): Act | undefined =>
    all().length > shown().length
      ? {
          verb: `${all().length - shown().length} more`,
          onAct: () => {
            setEvery(true)
          },
        }
      : undefined
  return (
    <Show when={all().length > 0}>
      <Section title="Analyzer" aside={analysisLine(props.found)} rest={rest()}>
        <For
          each={shown()}
          keyed={(found) => `${found.file}:${found.line}:${found.code}`}
        >
          {(found) => (
            <Row
              state={severityState(found())}
              title={found().message}
              meta={
                <Mono>
                  {found().file}:{found().line}
                </Mono>
              }
              end={{ text: found().code }}
            />
          )}
        </For>
      </Section>
    </Show>
  )
}
