import { describe, expect, test } from 'bun:test'
import {
  errorKind,
  flipped,
  kindChoices,
  pickedFrom,
  shownKinds,
} from './error-kinds'

const EVERY = ['crash', 'anr', 'non_fatal']

describe('the kinds of errors a list shows', () => {
  test('only the kinds there are can be picked, with how many', () => {
    const all = ['non_fatal', 'crash', 'non_fatal'].map((kind) => ({ kind }))
    expect(kindChoices(all)).toEqual([
      { id: 'crash', title: 'Crashes 1' },
      { id: 'non_fatal', title: 'Non-fatals 2' },
    ])
    expect(errorKind('SOMETHING_NEW')).toBe('crash')
  })

  test('caught errors wait for a press, unless there is nothing else', () => {
    const first = pickedFrom(null)
    expect(shownKinds(first, EVERY)).toEqual(['crash', 'anr'])
    expect(shownKinds(first, ['non_fatal'])).toEqual(['non_fatal'])
  })

  test('a press adds a kind or takes it away, and none means all', () => {
    expect(flipped(['crash', 'anr'], EVERY, 'non_fatal')).toEqual(EVERY)
    expect(flipped(EVERY, EVERY, 'crash')).toEqual(['anr', 'non_fatal'])
    const none = flipped(['anr'], EVERY, 'anr')
    expect(shownKinds(none, EVERY)).toEqual(EVERY)
  })

  test('a kind the app has none of now stays picked', () => {
    const next = flipped(['crash', 'anr'], ['crash', 'non_fatal'], 'crash')
    expect(next).toEqual(['anr'])
    // The rest of the list is what is left to show.
    expect(shownKinds(next, ['crash', 'non_fatal'])).toEqual([
      'crash',
      'non_fatal',
    ])
  })

  test('what a browser kept comes back, and nothing it does not know', () => {
    expect(pickedFrom('non_fatal,crash,odd')).toEqual(['crash', 'non_fatal'])
    expect(pickedFrom('')).toEqual([])
  })
})
