// What is new in a version, as the stores show it, and the sheet that
// writes it.
import { For, Show } from 'solid-js'
import { answer } from '../data/answer'
import {
  languagesOf,
  notesEdit,
  notesError,
  notesFrom,
  type NotesEdit,
} from '../data/release-notes'
import { useNotesActions } from '../data/release-notes-actions'
import { nowSeconds } from '../data/time'
import { useReleaseNotes } from '../data/use-tester-build'
import {
  Button,
  Empty,
  Field,
  Prose,
  Row,
  Section,
  Sheet,
  useOverlays,
} from '../kit'
import { useActionRunner, useSheetDraft } from './screen-helpers'

export function ReleaseNotes(props: {
  projectId: string
  version: string
  edits: boolean
}) {
  const overlays = useOverlays()
  const runner = useActionRunner()
  const asked = useReleaseNotes(
    () => props.projectId,
    () => props.version,
  )
  // The page does not wait for them.
  const notes = () => (asked.isSuccess ? answer(asked) : undefined)
  const actions = useNotesActions(() => props.projectId)
  const sheet = useSheetDraft<NotesEdit>(actions.save)
  const edit = sheet.draft
  const save = async () => {
    const now = edit()
    if (!now) return
    if (sheet.stopped(notesError(now))) return
    await sheet.submit(
      () => actions.save.mutate({ version: props.version, edit: now }),
      () => overlays.notify('Release notes saved'),
    )
  }
  const draft = async () => {
    const made = await runner.run(() => actions.draft.mutate(props.version), {
      failed: 'Could not draft the notes',
    })
    if (made) sheet.patch({ text: made.text })
  }
  const write = (locale: string) => (text: string) => {
    const now = edit()
    if (now) sheet.patch({ texts: new Map(now.texts).set(locale, text) })
  }
  return (
    <Show when={asked.isSuccess && (notes() || props.edits)}>
      <Section
        title="Release notes"
        aside={(() => {
          const now = notes()
          return now ? notesFrom(now, nowSeconds()) : undefined
        })()}
        action={
          props.edits
            ? {
                verb: notes() ? 'Edit' : 'Write notes',
                icon: 'edit',
                bare: notes() !== undefined,
                onAct: () => sheet.open(notesEdit(notes())),
              }
            : undefined
        }
      >
        <Show
          when={notes()}
          fallback={
            <Empty title={`Nothing written for ${props.version} yet`} />
          }
        >
          {(now) => <Row wrap title={<Prose text={now().text} />} />}
        </Show>
        <Sheet
          open={sheet.isOpen()}
          title={`Release notes for ${props.version}`}
          verb="Save"
          pending={actions.save.isPending}
          error={sheet.error(actions.save)}
          onClose={sheet.close}
          onDone={() => void save()}
        >
          <Field
            kind="long"
            label="English"
            value={edit()?.text ?? ''}
            error={sheet.wrong('text')}
            onChange={sheet.field('text')}
          />
          <Row title="From the commits since the last version">
            <Button
              pending={actions.draft.isPending}
              onClick={() => void draft()}
            >
              Draft
            </Button>
          </Row>
          <Field
            kind="code"
            label="Other languages"
            placeholder="de-DE, fr-FR"
            value={edit()?.languages ?? ''}
            error={sheet.wrong('languages')}
            onChange={sheet.field('languages')}
          />
          <For each={languagesOf(edit() ?? { languages: '' })}>
            {(locale) => (
              <Field
                kind="long"
                label={locale}
                value={edit()?.texts.get(locale) ?? ''}
                onChange={write(locale)}
              />
            )}
          </For>
        </Sheet>
      </Section>
    </Show>
  )
}
