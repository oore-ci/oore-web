// What is new in a version, in the languages its stores show: reading it,
// writing it, and drafting it from the commits since the last version.
import type { VersionReleaseNotes } from '@oore/client/models'
import { ago } from './time'

/** The language the main text is in. */
const MAIN = 'en-US'
const LOCALE = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/

/** The daemon takes a text up to this. */
export const MOST_NOTES = 4000

export interface NotesEdit {
  text: string
  /** "de-DE, fr-FR". */
  languages: string
  /** By language, also for one that was typed and then taken out. */
  texts: ReadonlyMap<string, string>
}

export function notesEdit(
  notes: VersionReleaseNotes | null | undefined,
): NotesEdit {
  const locales = notes?.locales ?? []
  return {
    text: notes?.text ?? '',
    languages: locales.map((each) => each.locale).join(', '),
    texts: new Map(locales.map((each) => [each.locale, each.text])),
  }
}

/** The other languages asked for, once each. */
export function languagesOf(edit: Pick<NotesEdit, 'languages'>): Array<string> {
  const typed = edit.languages.split(/[,\s]+/).filter(Boolean)
  return [...new Set(typed)].filter(
    (locale) => LOCALE.test(locale) && locale !== MAIN,
  )
}

type Wrong = [key: keyof NotesEdit, says: string]

export function notesError(edit: NotesEdit): Wrong | undefined {
  if (edit.text.trim() === '') return ['text', 'Write what is new']
  if (edit.text.length > MOST_NOTES) {
    return ['text', `${edit.text.length - MOST_NOTES} characters too many`]
  }
  const stray = edit.languages
    .split(/[,\s]+/)
    .find((locale) => locale && !LOCALE.test(locale))
  return stray
    ? ['languages', `${stray} is not a language, such as de-DE`]
    : undefined
}

/** "Written by Alex, 2h ago" or where the text comes from. */
export function notesFrom(notes: VersionReleaseNotes, now: number): string {
  const when = ago(now - notes.updated_at)
  if (notes.source === 'repository') {
    return `From ${notes.source_path ?? 'the repository'}, ${when}`
  }
  if (notes.source === 'commits') {
    return notes.drafted_since
      ? `Drafted from commits since ${notes.drafted_since}`
      : 'Drafted from commits'
  }
  return `Edited ${when}`
}
