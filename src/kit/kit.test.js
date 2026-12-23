import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'bun:test'

const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8')

// The kit is closed. A new export is a new thing every screen may use, so it
// is added here on purpose, in a change that says why the parts a screen has
// were not enough. (Notice belongs to the shell and is not exported.)
const PARTS = [
  'ActButton', // a button that is an Act, where a row has more than one
  'Browse', // a list with the one that is open beside it
  'Button',
  'Empty',
  'Faces',
  'Field',
  'Group', // rows of a list under a day or a state
  'Item', // one row of such a list
  'Log',
  'Menu',
  'Meter', // how far a rollout has got
  'Page',
  'Row',
  'Runs', // a line of its own for a Strip
  'Section',
  'Sheet',
  'Steps',
  'Strip', // a run of builds, or a day of them
  'Table',
  'Tabs',
  'Ticks', // a build's steps in a row, by how long each took
  'Track', // a release's way to everyone
  'useOverlays', // Confirm, and the toast line
  'Views', // what a list shows, beside its title
]
// Prose: release notes and what testers wrote, with their lists.
// Qr: a tester on a computer gets the install page onto a phone.
// Shot: the screenshot a tester sent with a note.
const VALUES = [
  'Bad',
  'Chip',
  'Copy',
  'Mono',
  'Prose',
  'Qr',
  'Sentence',
  'Shot',
  'Turn',
]
const HELPERS = ['Pending', 'coverLook', 'took']

test('the kit exports exactly its parts, values and helpers', () => {
  const exported = [...read('./index.ts').matchAll(/export \{([^}]*)\}/g)]
    .flatMap((match) => match[1].split(','))
    .map((name) => name.trim())
    .filter((name) => name && !name.startsWith('type '))
  const byName = (a, b) => a.localeCompare(b)
  assert.deepEqual(
    exported.toSorted(byName),
    [...PARTS, ...VALUES, ...HELPERS].toSorted(byName),
  )
})

test('colours live in the tokens and nowhere else', () => {
  const rules = read('./kit.css').replaceAll(/:root[^{]*\{[^}]*\}/g, '')
  assert.deepEqual(rules.match(/#[0-9a-f]{3,8}\b/gi), null)
})
