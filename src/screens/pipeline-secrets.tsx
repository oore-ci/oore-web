// The secrets only one pipeline reads.
import type { Pipeline } from '@oore/client/models'
import { useCredentials } from '../data/credential-actions'
import { Secrets } from './secrets'

export function PipelineSecrets(props: { pipeline: Pipeline }) {
  const known = useCredentials(() => props.pipeline.project_id)
  return (
    <Secrets
      scope={{ pipelineId: props.pipeline.id }}
      projectId={props.pipeline.project_id}
      known={known}
    />
  )
}
