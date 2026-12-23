import { expect, test } from 'bun:test'
import {
  languagesOf,
  MOST_NOTES,
  notesEdit,
  notesError,
  notesFrom,
} from './release-notes'

test('notes are opened with every language they have', () => {
  const edit = notesEdit({
    text: 'New',
    locales: [{ locale: 'de-DE', text: 'Neu' }],
  })
  expect(edit.languages).toBe('de-DE')
  expect(edit.texts.get('de-DE')).toBe('Neu')
  expect(notesEdit(null).text).toBe('')
})

test('languages are read as people type them', () => {
  expect(languagesOf({ languages: 'de-DE,fr-FR  de-DE en-US x!' })).toEqual([
    'de-DE',
    'fr-FR',
  ])
})

test('what is wrong is said at its field', () => {
  const edit = { text: 'New', languages: '', texts: new Map() }
  expect(notesError(edit)).toBeUndefined()
  expect(notesError({ ...edit, text: ' ' })?.[0]).toBe('text')
  expect(notesError({ ...edit, text: 'a'.repeat(MOST_NOTES + 3) })?.[1]).toBe(
    '3 characters too many',
  )
  expect(notesError({ ...edit, languages: 'German!' })?.[0]).toBe('languages')
})

test('notes say where they come from', () => {
  const notes = { updated_at: 940, source: 'manual' }
  expect(notesFrom(notes, 1000)).toBe('Edited 1m ago')
  expect(
    notesFrom({ ...notes, source: 'commits', drafted_since: '2.4.0' }, 1000),
  ).toBe('Drafted from commits since 2.4.0')
  expect(
    notesFrom(
      { ...notes, source: 'repository', source_path: 'CHANGELOG.md' },
      1000,
    ),
  ).toBe('From CHANGELOG.md, 1m ago')
})
