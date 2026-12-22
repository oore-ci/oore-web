// Where an Oore has one app, Home lists its pipelines too.
import type { Build, Project } from '@oore/client/models'
import { listPipelinesOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { answer } from '../data/answer'
import { optional } from '../data/cache'
import { client } from '../data/client'
import { Pipelines } from './app-pipelines'

export default function HomePipelines(props: {
  app: Project
  builds: Array<Build>
}) {
  const asked = useQuery(() =>
    optional(
      listPipelinesOptions({
        client: client(),
        path: { project_id: props.app.id },
      }),
    ),
  )
  return (
    <Pipelines
      app={props.app}
      pipelines={answer(asked)?.pipelines ?? []}
      builds={props.builds}
    />
  )
}
