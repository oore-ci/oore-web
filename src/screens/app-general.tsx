// What an app is called and which branch it follows, and the way to delete
// it.
import type { Project } from '@oore/client/models'
import { useNavigate } from '@solidjs/router'
import type { useAppActions } from '../data/app-actions'
import { links } from '../data/links'
import { Button, Field, Row, Section } from '../kit'
import { useActionRunner, useUnsavedDraft } from './screen-helpers'

type Actions = ReturnType<typeof useAppActions>

export function AppGeneral(props: { project: Project; actions: Actions }) {
  const runner = useActionRunner()
  const before = () => ({
    name: props.project.name,
    description: props.project.description ?? '',
    branch: props.project.default_branch ?? '',
    adds: props.project.auto_add_pipelines,
  })
  const { now, set, discard } = useUnsavedDraft(before)
  const changed = () => JSON.stringify(now()) !== JSON.stringify(before())
  const unnamed = () => now().name.trim() === ''
  const save = async () => {
    const edit = now()
    const saved = await runner.run(
      () =>
        props.actions.update.mutate({
          name: edit.name.trim(),
          description: edit.description.trim() || null,
          default_branch: edit.branch.trim() || null,
          auto_add_pipelines: edit.adds,
        }),
      {
        done: `${edit.name.trim()} settings saved`,
        failed: 'Could not save the app',
      },
    )
    if (saved) discard()
  }
  return (
    <Section
      title="General"
      action={
        changed() && !unnamed()
          ? {
              verb: 'Save changes',
              pending: props.actions.update.isPending,
              onAct: () => void save(),
            }
          : undefined
      }
    >
      <Field
        kind="text"
        label="Name"
        value={now().name}
        error={unnamed() ? 'Name the app' : undefined}
        onChange={set('name')}
      />
      <Field
        kind="text"
        label="Description"
        value={now().description}
        onChange={set('description')}
      />
      <Field
        kind="code"
        label="Default branch"
        value={now().branch}
        onChange={set('branch')}
      />
      <Field
        kind="toggle"
        label="Add pipelines found in the repository"
        value={now().adds}
        onChange={set('adds')}
      />
    </Section>
  )
}

export function DeleteApp(props: { project: Project; actions: Actions }) {
  const navigate = useNavigate()
  const runner = useActionRunner()
  const remove = () => {
    const { name } = props.project
    return runner.confirmAndRun(
      {
        title: `Delete ${name}?`,
        consequence: 'Its pipelines, builds, files and releases go with it.',
        verb: 'Delete app',
      },
      async () => {
        await props.actions.remove.mutate()
        navigate(links.apps())
      },
      { done: `Deleted ${name}`, failed: 'Could not delete the app' },
    )
  }
  return (
    <Section title="Danger zone" danger>
      <Row
        title="Delete this app"
        meta="With its pipelines, builds, files and releases"
      >
        <Button danger onClick={() => void remove()}>
          Delete app
        </Button>
      </Row>
    </Section>
  )
}
