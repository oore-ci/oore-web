// Saving the notes of a version, and drafting them from its commits.
import { draftReleaseNotes, updateReleaseNotes } from '@oore/client/operations'
import { client } from './client'
import { mutateAction } from './refresh'
import { languagesOf, type NotesEdit } from './release-notes'

export function useNotesActions(projectId: () => string) {
  const at = (version: string) => ({
    client: client(),
    path: { project_id: projectId(), version_name: version },
  })
  return {
    save: mutateAction(
      (sent: { version: string; edit: NotesEdit }) =>
        updateReleaseNotes({
          ...at(sent.version),
          body: {
            text: sent.edit.text.trim(),
            locales: languagesOf(sent.edit).flatMap((locale) => {
              const text = sent.edit.texts.get(locale)?.trim()
              return text ? [{ locale, text }] : []
            }),
          },
        }),
      'Releases',
      'Builds',
    ),
    draft: mutateAction((version: string) => draftReleaseNotes(at(version))),
  }
}
