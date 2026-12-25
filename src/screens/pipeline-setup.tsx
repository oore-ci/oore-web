// A pipeline's setup, a row each: its file, or the build Oore keeps for it,
// and its secrets. How it signs and where it publishes is in the file.
import type { Pipeline } from '@oore/client/models'
import { listPipelineSecretsOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { Show } from 'solid-js'
import { answer } from '../data/answer'
import { optional } from '../data/cache'
import { client } from '../data/client'
import { ownBuild } from '../data/pipelines'
import { joinMeta } from '../data/words'
import { Mono, Row, Section } from '../kit'
import { PipelineBuilds } from './pipeline-builds'

export function PipelineSetup(props: { pipeline: Pipeline; edits: boolean }) {
  const secrets = useQuery(() =>
    optional(
      listPipelineSecretsOptions({
        client: client(),
        path: { pipeline_id: props.pipeline.id },
      }),
    ),
  )
  const secretNames = () =>
    (answer(secrets)?.secrets ?? []).map((secret) => secret.name)
  const file = () =>
    joinMeta(props.pipeline.config_path, props.pipeline.workflow)

  return (
    <Section title="Setup">
      <Show
        when={ownBuild(props.pipeline)}
        fallback={<Row title="File" meta={<Mono>{file()}</Mono>} />}
      >
        {(builds) => (
          <PipelineBuilds
            pipeline={props.pipeline}
            line={builds()}
            edits={props.edits}
          />
        )}
      </Show>
      <Show when={secretNames().length > 0}>
        <Row title="Secrets" meta={<Mono>{secretNames().join(', ')}</Mono>} />
      </Show>
    </Section>
  )
}
