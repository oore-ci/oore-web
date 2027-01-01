// Add pipeline: build from one of the repository's pipeline files, or for an
// app Oore knows from a starter, whose first build starts at once.
import type { Project } from '@oore/client/models'
import { createPipeline } from '@oore/client/operations'
import {
  detectProjectAppOptions,
  listRepositoryConfigFilesOptions,
} from '@oore/client/solid-query'
import { useNavigate } from '@solidjs/router'
import { useMutation, useQuery } from '@tanstack/solid-query'
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  onFlush,
  Show,
} from 'solid-js'
import { broken, offers, pipelineRequest, TYPED } from '../data/add-pipeline'
import { optional, when } from '../data/cache'
import { client } from '../data/client'
import { links } from '../data/links'
import { refresh } from '../data/refresh'
import { refusal } from '../data/refusal'
import { useRunBuild } from '../data/run-build'
import { Bad, Field, Row, Sheet, useOverlays } from '../kit'

/** Stands for "the pipeline runs whichever workflow the push asks for". */
const ANY = ''

export function AddPipeline(props: {
  open: boolean
  project: Project
  onClose: () => void
}) {
  const navigate = useNavigate()
  const overlays = useOverlays()
  const path = () => ({ project_id: props.project.id })
  const listed = useQuery(() =>
    when(
      optional(
        listRepositoryConfigFilesOptions({ client: client(), path: path() }),
      ),
      props.open,
    ),
  )
  const detected = useQuery(() =>
    when(
      optional(detectProjectAppOptions({ client: client(), path: path() })),
      props.open,
    ),
  )
  /** Both answers are in, so the choice does not change under the person. */
  const read = () => listed.isSuccess && detected.isSuccess
  const found = createMemo(() =>
    listed.isSuccess && detected.isSuccess
      ? offers(listed.data?.files ?? [], detected.data)
      : [],
  )
  const choices = createMemo(() => [
    ...found().map((each) => ({ id: each.id, title: each.title })),
    { id: TYPED, title: 'Another file' },
  ])

  const [picked, setPicked] = createSignal<string>()
  const [typedPath, setTypedPath] = createSignal('')
  const [typedName, setTypedName] = createSignal<string>()
  const [workflow, setWorkflow] = createSignal(ANY)

  const offer = () =>
    picked() === TYPED
      ? undefined
      : (found().find((each) => each.id === picked()) ?? found()[0])
  const name = () => typedName() ?? offer()?.name ?? ''
  const workflows = createMemo(() => [
    { id: ANY, title: 'Any' },
    ...(offer()?.workflows ?? []).map((each) => ({ id: each, title: each })),
  ])
  const request = () =>
    pipelineRequest({
      offer: offer(),
      path: typedPath(),
      name: name(),
      workflow: workflow(),
    })

  const add = useMutation(() => ({
    mutationFn: (body: NonNullable<ReturnType<typeof pipelineRequest>>) =>
      createPipeline({ client: client(), path: path(), body }),
    onSuccess: () => refresh('Pipelines', 'Projects'),
  }))
  const run = useRunBuild()

  const [missing, setMissing] = createSignal<'file' | 'name'>()
  createEffect(request, () => {
    setMissing(undefined)
  })

  const resetDraft = () => {
    add.reset()
    run.reset()
    setPicked(undefined)
    setTypedPath('')
    setTypedName(undefined)
    setWorkflow(ANY)
  }
  createEffect(
    () => props.open,
    (open) => {
      if (open) resetDraft()
    },
  )

  const done = async () => {
    const body = request()
    if (!body) {
      setMissing(
        !offer() && typedPath().trim() === ''
          ? 'file'
          : name().trim() === ''
            ? 'name'
            : 'file',
      )
      return
    }
    const runsNow = offer()?.runsNow ?? false
    let pipelineId: string
    try {
      pipelineId = (await add.mutate(body)).pipeline.id
    } catch {
      // The sheet stays open and says so.
      return
    }
    const made = links.pipeline(props.project.id, pipelineId)
    if (!runsNow) {
      onFlush(() => props.onClose())
      navigate(made)
      return
    }
    try {
      const started = await run.mutate({
        projectId: props.project.id,
        pipelineId,
        branch: '',
      })
      onFlush(() => props.onClose())
      navigate(links.build(started.build.id))
    } catch (cause) {
      onFlush(() => props.onClose())
      navigate(made)
      overlays.fail(refusal(cause, 'Could not start the build'))
    }
  }

  return (
    <Sheet
      open={props.open}
      title={`Add a pipeline to ${props.project.name}`}
      verb={offer()?.runsNow ? 'Add and run build' : 'Add'}
      pending={add.isPending || run.isPending}
      error={
        add.isError
          ? refusal(add.error, 'Could not add the pipeline')
          : undefined
      }
      onClose={() => props.onClose()}
      onDone={() => void done()}
    >
      <Show when={read()}>
        <For
          each={broken(listed.data?.files ?? [])}
          keyed={(file) => file.path}
        >
          {(file) => (
            <Row
              wrap
              state="bad"
              title={file().path}
              meta={<Bad>{file().error}</Bad>}
            />
          )}
        </For>
        <Show when={found().length > 0}>
          <Field
            kind="select"
            label="Builds"
            value={offer()?.id ?? TYPED}
            options={choices()}
            onChange={setPicked}
          />
        </Show>
        <Show when={!offer()}>
          <Field
            kind="code"
            label="File"
            value={typedPath()}
            placeholder=".oore/release.yaml"
            error={
              missing() === 'file' ? 'Type the path of the file' : undefined
            }
            onChange={setTypedPath}
          />
        </Show>
        <Field
          kind="text"
          label="Name"
          value={name()}
          error={missing() === 'name' ? 'Name the pipeline' : undefined}
          onChange={setTypedName}
        />
        <Show when={workflows().length > 1}>
          <Field
            kind="select"
            label="Workflow"
            value={workflow()}
            options={workflows()}
            onChange={setWorkflow}
          />
        </Show>
      </Show>
    </Sheet>
  )
}
