// The Run button, pressed from a page about no app. With one pipeline there
// is nothing to choose, so its sheet opens over the page; else the command
// bar asks which.
import type { Project } from '@oore/client/models'
import { listPipelinesOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createEffect, createMemo, createSignal, onFlush, Show } from 'solid-js'
import { answer } from '../data/answer'
import { optional, when } from '../data/cache'
import { client } from '../data/client'
import type { Asked } from '../data/find-open'
import { startable } from '../data/run-build'
import { useEveryApp } from '../data/use-every-app'
import { RunBuild } from '../screens/run-build'

export default function RunOne(props: {
  /** A new one for each press. */
  asked: Asked
  onMany: () => void
}) {
  const apps = useEveryApp()
  /** The only app there is: `null` when there are more or none. */
  const only = createMemo((): Project | null | undefined => {
    if (apps.isError) return null
    if (!apps.isSuccess) return undefined
    const { projects, total } = apps.data
    return total === 1 ? projects[0] : null
  })
  const listed = useQuery(() =>
    when(
      optional(
        listPipelinesOptions({
          client: client(),
          path: { project_id: only()?.id ?? '' },
        }),
      ),
      !!only(),
    ),
  )
  const pipelines = createMemo(() =>
    listed.isSuccess ? startable(answer(listed)?.pipelines ?? []) : undefined,
  )
  const [sheet, setSheet] = createSignal(false)
  let answered: Asked | undefined
  createEffect(
    () => {
      const { asked } = props
      if (only() === null) return { asked, one: false }
      const its = pipelines()
      return its && { asked, one: its.length === 1 }
    },
    (known) => {
      // What is learned later changes nothing about a press already answered.
      if (!known || known.asked === answered) return
      answered = known.asked
      if (known.one) setSheet(true)
      else props.onMany()
    },
  )
  return (
    <Show when={only()}>
      {(project) => (
        <RunBuild
          open={sheet()}
          project={project()}
          pipelines={pipelines() ?? []}
          pipelineId={pipelines()?.[0]?.id}
          onClose={() => onFlush(() => setSheet(false))}
        />
      )}
    </Show>
  )
}
