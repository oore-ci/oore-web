// What testers wrote about a build, with their pictures, and writing one.
import type { Build, BuildFeedback } from '@oore/client/models'
import { For, Show } from 'solid-js'
import { MOST_PICTURE, noteAbout, phoneOf } from '../data/sharing'
import { base64 } from '../data/files'
import { useNotes, useScreenshot, useWriteNote } from '../data/sharing-actions'
import { since } from '../data/time'
import {
  Empty,
  Field,
  Row,
  Section,
  Sheet,
  Shot,
  useOverlays,
  type Act,
} from '../kit'
import { useSheetDraft } from './screen-helpers'

function Note(props: { note: BuildFeedback }) {
  const picture = useScreenshot(
    () => props.note.build_id,
    () => props.note.id,
  )
  return (
    <Show
      when={picture.src()}
      fallback={
        <Show when={picture.failed()}>
          <Empty title="The screenshot did not load" />
        </Show>
      }
    >
      {(src) => <Shot src={src()} label="Screenshot of the app" />}
    </Show>
  )
}

export function TesterNotes(props: { buildId: string; action?: Act }) {
  const notes = useNotes(() => props.buildId)
  return (
    <Show when={notes().length > 0}>
      <Section
        title="Tester notes"
        count={notes().length}
        action={props.action}
      >
        <For each={notes()} keyed={(note) => note.id}>
          {(note) => (
            <Row
              wrap
              face={note().author_name ?? note().author_email}
              title={note().message}
              meta={[
                note().author_name ?? note().author_email,
                noteAbout(note()),
              ]
                .filter(Boolean)
                .join(' · ')}
              drawing={
                <Show when={note().has_screenshot}>
                  <Note note={note()} />
                </Show>
              }
              when={since(note().created_at)}
            />
          )}
        </For>
      </Section>
    </Show>
  )
}

interface NoteEdit {
  message: string
  device: string
  os: string
  pictures: Array<File>
}

/** The sheet that writes a note, filled with what the browser knows. */
export function useNoteSheet(build: () => Build) {
  const overlays = useOverlays()
  const write = useWriteNote(() => build().id)
  const sheet = useSheetDraft<NoteEdit>(write)
  const version = () => {
    const { version_name: name, version_code: code } = build()
    return name ? [name, code].filter(Boolean).join('+') : undefined
  }
  const open = () =>
    sheet.open({
      message: '',
      ...phoneOf(navigator.userAgent),
      pictures: [],
    })
  const send = async () => {
    const draft = sheet.draft()
    if (!draft) return
    if (draft.message.trim() === '') {
      sheet.refuse('message', 'Say what you saw')
      return
    }
    const picture = draft.pictures[0]
    if (picture && picture.size > MOST_PICTURE) {
      sheet.refuse('pictures', 'The picture is over 5 MB')
      return
    }
    await sheet.submit(
      async () =>
        write.mutate({
          message: draft.message,
          device: draft.device,
          os: draft.os,
          version: version(),
          picture: picture && (await base64(picture)),
        }),
      () => overlays.notify('Note sent'),
    )
  }
  return {
    act: (): Act => ({ verb: 'Write a note', onAct: open }),
    open,
    Sheet: () => (
      <Sheet
        open={sheet.isOpen()}
        title={`Note on #${build().build_number}`}
        verb="Send note"
        pending={write.isPending}
        error={sheet.error(write, 'Could not send the note')}
        onClose={sheet.close}
        onDone={() => void send()}
      >
        <Field
          kind="long"
          label="What you saw"
          value={sheet.draft()?.message ?? ''}
          error={sheet.wrong('message')}
          onChange={sheet.field('message')}
        />
        <Field
          kind="file"
          label="Screenshot"
          accept=".png,.jpg,.jpeg,.webp"
          value={sheet.draft()?.pictures ?? []}
          error={sheet.wrong('pictures')}
          onChange={sheet.field('pictures')}
        />
        <Field
          kind="text"
          label="Phone"
          value={sheet.draft()?.device ?? ''}
          onChange={sheet.field('device')}
        />
        <Field
          kind="text"
          label="System"
          value={sheet.draft()?.os ?? ''}
          onChange={sheet.field('os')}
        />
      </Sheet>
    ),
  }
}
