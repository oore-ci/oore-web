// What `dart analyze` found in a build, the worst first.
import type { BuildAnalysisResponse } from '@oore/client/models'
import { For, Show } from 'solid-js'
import { analysisLine, severityState } from '../data/build-quality'
import { Mono, Row, Section } from '../kit'
import { useFolded } from './reactive-hooks'

const FIRST = 5

export function Analysis(props: {
  found: BuildAnalysisResponse | null | undefined
}) {
  const all = () => props.found?.analysis?.diagnostics ?? []
  const { shown, rest } = useFolded(all, (found) => found.slice(0, FIRST))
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
