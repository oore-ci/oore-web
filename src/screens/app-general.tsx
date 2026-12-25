// What an app is called and which branch it follows, and the way to delete
// it.
import type { Project } from '@oore/client/models'
import { useNavigate } from '@solidjs/router'
import type { useAppActions } from '../data/app-actions'
import { links } from '../data/links'
import { logoSaid } from '../data/logo-rules'
import { Button, Field, Row, Section, useUnsaved } from '../kit'
import type { useAppLogo } from './app-logo'
import { useActionRunner, useUnsavedDraft } from './screen-helpers'

type Actions = ReturnType<typeof useAppActions>

export function AppGeneral(props: {
  project: Project
  actions: Actions
  logo: ReturnType<typeof useAppLogo>
}) {
  const runner = useActionRunner()
  const before = () => ({
    name: props.project.name,
    description: props.project.description ?? '',
    branch: props.project.default_branch ?? '',
    adds: props.project.auto_add_pipelines,
  })
  const { now, set, discard } = useUnsavedDraft(before)
  const changes = () => {
    const [was, is] = [before(), now()]
    return [
      was.name !== is.name,
      was.description !== is.description,
      was.branch !== is.branch,
      was.adds !== is.adds,
    ].filter(Boolean).length
  }
  const unnamed = () => now().name.trim() === ''
  const save = async () => {
    const edit = now()
    if (unnamed() || changes() === 0) return
    const saved = await runner.run(
      () =>
        props.actions.update.mutate({
          name: edit.name.trim(),
          // Empty clears it; leaving it out would keep what it was.
          description: edit.description.trim(),
          default_branch: edit.branch.trim(),
          auto_add_pipelines: edit.adds,
        }),
      {
        done: `${edit.name.trim()} settings saved`,
        failed: 'Could not save the app',
      },
    )
    if (saved) discard()
  }
  // The page asks for it, and asks again before it is left behind.
  useUnsaved(() => ({
    count: changes(),
    pending: props.actions.update.isPending,
    onDiscard: discard,
    onSave: () => void save(),
  }))
  return (
    <Section title="General">
      <Row
        app={{ id: props.project.id, name: props.project.name }}
        title="Logo"
        meta={logoSaid(props.logo.source())}
      >
        <Button onClick={props.logo.open}>Change logo</Button>
      </Row>
      <Field
        kind="text"
        label="Name"
        value={now().name}
        error={unnamed() ? 'Name the app' : undefined}
        onChange={set('name')}
        onEnter={() => void save()}
      />
      <Field
        kind="text"
        label="Description"
        value={now().description}
        onChange={set('description')}
        onEnter={() => void save()}
      />
      <Field
        kind="code"
        label="Default branch"
        value={now().branch}
        onChange={set('branch')}
        onEnter={() => void save()}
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
        danger: true,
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
