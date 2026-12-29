import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'bun:test'

const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8')

// The kit is closed. A new export is a new thing every screen may use, so it
// is added here on purpose, in a change that says why the parts a screen has
// were not enough. (Notice belongs to the shell and is not exported.)
const PARTS = [
  'Badge', // a state in a word
  'ActButton', // a button that is an Act, where a row has more than one
  'Button',
  'Callout', // why a build failed, over its tabs
  'Chart', // days side by side, with their scale
  'Columns', // two of them, side by side
  'Covers', // the apps that use a key, by their logos
  'Empty',
  'Faces',
  'Field',
  'Figures',
  'Filters', // numbers that pick what the Graph under them draws
  'Graph', // values over days, a line for each version or app
  'Group', // rows of a list under a day or a state
  'Icon',
  'Log',
  'Menu',
  'Meter', // how far a rollout has got
  'Page',
  'Row',
  'Runs', // a line of its own for a Strip
  'Search',
  'Section',
  'Sheet',
  'Stage', // a release in a list: its state, its bar, what is next
  'Stats', // a few numbers beside each other
  'Steps',
  'Strip', // a run of builds, or a day of them
  'Table',
  'Tabs',
  'Track', // a release's way to everyone
  'stayNear', // the focus, after a press took its own button away
  'useOverlays', // Confirm, and the toast line
  'useUnsaved', // a form in a tab: its page asks before it is lost
  'Views', // what a list shows, beside its title
]
// Prose: release notes and what testers wrote, with their lists.
// Qr: a tester on a computer gets the install page onto a phone.
// Lines: two lines in one cell of a table.
// Values: the details beside a build's summary.
// When: how long ago, with the exact time and zone on hover.
// Coming: a word or lines whose answer is on its way.
// Coded: a sentence that names a file, an option or a command.
// Command: a line to run on another machine, as wide as its section.
// Place: where a crash is, cut at its front.
// Shot: the screenshot a tester sent with a note.
const VALUES = [
  'Bad',
  'Chip',
  'Coded',
  'Coming',
  'Command',
  'Copy',
  'Lines',
  'Mono',
  'Place',
  'Prose',
  'Qr',
  'Sentence',
  'Shot',
  'Turn',
  'Values',
  'When',
]
const HELPERS = ['Pending', 'scaleTop', 'took']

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

// What never ends must be the browser's to move without the page, or an open
// tab draws itself again sixty times a second. `rotate` is not: a turn is
// written as a `transform`.
test('what moves without end costs the page nothing', () => {
  const css = read('./kit.css').replaceAll(/\/\*[\s\S]*?\*\//g, '')
  const endless = [
    ...css.matchAll(/([^{};]+)\{[^{}]*animation:\s*([\w-]+)[^;]*\binfinite\b/g),
  ].map(([, selector, name]) => ({ selector: selector.trim(), name }))
  assert.deepEqual(endless, [
    { selector: '.badge i', name: 'beats' },
    { selector: '.st.turns', name: 'turns' },
    { selector: '.going::before', name: 'going' },
  ])
  for (const { name } of endless) {
    const [, body] = css.match(
      new RegExp(`@keyframes ${name} \\{((?:[^{}]*\\{[^{}]*\\})*)`),
    )
    const moved = [...body.matchAll(/([\w-]+):/g)].map(([, what]) => what)
    assert.ok(moved.length > 0)
    for (const what of moved) {
      assert.match(what, /^(transform|translate|scale|opacity)$/, name)
    }
  }
})
