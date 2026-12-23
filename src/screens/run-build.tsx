// Run build: which pipeline, which branch, and the workflow when the
// pipeline's file has more than one.
import type { Pipeline, Project } from '@oore/client/models'
import { listPipelineWorkflowsOptions } from '@oore/client/solid-query'
import { useNavigate } from '@solidjs/router'
import { useQuery } from '@tanstack/solid-query'
import { createEffect, createMemo, createSignal, onFlush, Show } from 'solid-js'
import { scoped, when } from '../data/cache'
import { client } from '../data/client'
import { links } from '../data/links'
import { platformName } from '../data/pipelines'
import { commitError, startable, useRunBuild } from '../data/run-build'
import { refusal } from '../data/refusal'
import { Button, Field, Row, Sheet, useOverlays } from '../kit'

export function RunBuild(props: {
  open: boolean
  project: Project
  pipelines: Array<Pipeline>
  /** The pipeline the page is about, when it is about one. */
  pipelineId?: string
  onClose: () => void
}) {
  const navigate = useNavigate()
  const overlays = useOverlays()
  const run = useRunBuild()
  const choices = () => startable(props.pipelines)

  const [pickedPipeline, setPickedPipeline] = createSignal<string>()
  const [typedBranch, setTypedBranch] = createSignal<string>()
  const [pickedWorkflow, setPickedWorkflow] = createSignal<string>()

  // Asked for now and then, so they wait behind one button.
  const [more, setMore] = createSignal(false)
  const [commit, setCommit] = createSignal('')
  const [platforms, setPlatforms] = createSignal<Array<string>>([])
  const [rehearsal, setRehearsal] = createSignal(false)
  const [notes, setNotes] = createSignal('')
  const [wrong, setWrong] = createSignal<string>()

  const resetDraft = () => {
    run.reset()
    setMore(false)
    setCommit('')
    setPlatforms([])
    setRehearsal(false)
    setNotes('')
    setWrong(undefined)
    setPickedPipeline(undefined)
    setTypedBranch(undefined)
    setNoBranch(undefined)
    setPickedWorkflow(undefined)
  }
  createEffect(
    () => props.open,
    (open) => {
      if (open) resetDraft()
    },
  )

  const pipeline = () => {
    const wanted = pickedPipeline() ?? props.pipelineId
    return choices().find((choice) => choice.id === wanted) ?? choices()[0]
  }
  /** What an empty box builds, and the box says so. */
  const usual = () => props.project.default_branch ?? undefined
  const branch = () => typedBranch() ?? usual() ?? ''
  const [noBranch, setNoBranch] = createSignal<string>()

  // Asked once per pipeline, however often the page's answers refresh.
  const asksFor = createMemo(() => {
    const chosen = pipeline()
    return props.open && chosen && !chosen.workflow ? chosen.id : undefined
  })
  const listed = useQuery(() =>
    when(
      scoped(
        listPipelineWorkflowsOptions({
          client: client(),
          path: { pipeline_id: asksFor() ?? '' },
        }),
      ),
      asksFor() !== undefined,
    ),
  )
  // The workflow is only a question when the file offers a choice.
  const workflows = () =>
    !pipeline()?.workflow && listed.isSuccess ? listed.data.workflows : []
  const workflow = () => {
    if (workflows().length < 2) return undefined
    const names = workflows().map((each) => each.name)
    const wanted = pickedWorkflow()
    if (wanted && names.includes(wanted)) return wanted
    const usual = listed.isSuccess ? listed.data.default_workflow : undefined
    return usual && names.includes(usual) ? usual : names[0]
  }

  const offered = () =>
    (pipeline()?.execution_config.platforms ?? []).map((id) => ({
      id,
      title: platformName(id),
    }))

  const start = async () => {
    const chosen = pipeline()
    if (!chosen) return
    if (branch().trim() === '' && !usual()) {
      setNoBranch('Type a branch')
      return
    }
    const refused = commitError(commit())
    setWrong(refused)
    if (refused) return
    try {
      const made = await run.mutate({
        projectId: props.project.id,
        pipelineId: chosen.id,
        branch: branch().trim() || (usual() ?? ''),
        workflow: workflow(),
        commit: commit(),
        platforms: offered()
          .map((each) => each.id)
          .filter((id) => platforms().includes(id)),
        rehearsal: rehearsal(),
        notes: notes(),
      })
      onFlush(() => props.onClose())
      overlays.notify(
        `${props.project.name} #${made.build.build_number} queued`,
      )
      navigate(links.build(made.build.id))
    } catch {
      // The sheet stays open and says so.
    }
  }

  return (
    <Sheet
      open={props.open}
      title={`Run ${props.pipelineId ? (pipeline()?.name ?? '') : props.project.name}`}
      verb="Run build"
      pending={run.isPending}
      error={
        run.isError
          ? refusal(run.error, 'Could not start the build')
          : undefined
      }
      onClose={() => {
        resetDraft()
        props.onClose()
      }}
      onDone={() => void start()}
    >
      <Show when={choices().length > 1}>
        <Field
          kind="select"
          label="Pipeline"
          value={pipeline()?.id ?? ''}
          options={choices().map((choice) => ({
            id: choice.id,
            title: choice.name,
          }))}
          onChange={setPickedPipeline}
        />
      </Show>
      <Field
        kind="code"
        label="Branch"
        value={branch()}
        placeholder={usual()}
        error={noBranch()}
        onChange={(next) => {
          setTypedBranch(next)
          setNoBranch(undefined)
        }}
      />
      <Show when={workflow()}>
        {(chosen) => (
          <Field
            kind="select"
            label="Workflow"
            value={chosen()}
            options={workflows().map((each) => ({
              id: each.name,
              title: each.name,
            }))}
            onChange={setPickedWorkflow}
          />
        )}
      </Show>
      <Show
        when={more()}
        fallback={
          <Row
            title={
              <Button quiet onClick={() => setMore(true)}>
                More options
              </Button>
            }
          />
        }
      >
        <Field
          kind="code"
          label="Commit"
          placeholder="Newest on the branch"
          value={commit()}
          error={wrong()}
          onChange={setCommit}
        />
        <Show when={offered().length > 1}>
          <Field
            kind="checks"
            label="Only for"
            value={platforms()}
            options={offered()}
            onChange={setPlatforms}
          />
        </Show>
        <Field
          kind="long"
          label="What is new, for testers and stores"
          value={notes()}
          onChange={setNotes}
        />
        <Field
          kind="toggle"
          label="Rehearse, and send nothing to the stores"
          value={rehearsal()}
          onChange={setRehearsal}
        />
      </Show>
    </Sheet>
  )
}
