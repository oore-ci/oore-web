import { expect, test } from 'bun:test'
import { best, near, share } from '../data/find'
import { namesOf, partsFor, verbsFor } from './find-places'
import { placesFor, settingsFor } from './places'

const item = (title, more) => ({ id: title, title, ...more })

/** What a demo Oore holds, enough of it to get in the way. */
const APPS = ['FlutterShop', 'InternalAdmin', 'NativePayments', 'PocketNotes']
const COMMITS = [
  '#146 Tidy up the settings screen',
  '#145 Fix crash when the cart is empty',
  '#144 Invite friends from the profile',
  '#143 Rotate the photo in the editor',
  '#142 Add app icon for dark mode',
  '#141 Bump Stripe to 11',
]

function search(typed, role = 'owner') {
  const go = [
    ...[...placesFor(role), ...settingsFor(role)].map((place) =>
      item(place.title, { ...place, names: namesOf(place.href) }),
    ),
    ...partsFor(role),
  ]
  const kinds = [
    ['Apps', APPS.map((name) => item(name, { of: `acme/${name}` }))],
    [
      'Do',
      [
        ...verbsFor(role),
        item('Halt FlutterShop 2.4.0 (141)', { also: 'stop' }),
      ],
    ],
    ['Go to', go],
    ['People', [item('Morgan Lee', { of: 'Developer' })]],
    ['Runners', [item('mac-studio-m2-ultra', { also: 'machine runner' })]],
    [
      'Releases',
      [
        item('FlutterShop 2.4.0 (141)', {
          of: 'Google Play · Internal · Live',
          also: 'release promote',
        }),
      ],
    ],
    [
      'Builds',
      COMMITS.map((title, at) =>
        item(title, {
          of: 'FlutterShop',
          also: `build main ${at === 5 ? 'e5f6a7b' : ''} ${at === 1 ? 'failed' : 'succeeded'}`,
        }),
      ),
    ],
    ['Oore', [item('Dark theme', { also: 'appearance colour mode' })]],
  ]
  const groups = share(
    kinds.map(([title, items]) => ({ title, items: best(items, typed, 12) })),
    typed,
    12,
  )
  return groups.flatMap((group) => group.items.map((each) => each.title))
}

// What a person might type, and what Enter has to take.
const WANTED = [
  // The nineteen of the task flow study.
  ['dark mode', 'Dark theme', 'any'],
  ['halt', 'Halt FlutterShop 2.4.0 (141)'],
  ['2.4.0', 'FlutterShop 2.4.0 (141)', 'any'],
  ['failed', 'Failed builds'],
  ['stripe', '#141 Bump Stripe to 11'],
  ['e5f6a7b', '#141 Bump Stripe to 11'],
  ['settings', 'General'],
  ['invite', 'Invite user'],
  ['rotate', 'Signing and secrets', 'any'],
  ['retention', 'Storage'],
  ['promote', 'FlutterShop 2.4.0 (141)'],
  ['add app', 'Add app'],
  ['add runner', 'Add runner'],
  ['morgan', 'Morgan Lee'],
  ['crash', 'Crashes'],
  // More of the same kind.
  ['anr', 'Crashes'],
  ['slack', 'Notifications'],
  ['github', 'Git sources'],
  ['disk', 'Storage'],
  ['upgrade', 'Updates'],
  ['history', 'Audit log'],
  ['who', 'Audit log'],
  ['people', 'Users'],
  ['add person', 'Invite user'],
  ['new app', 'Add app'],
  ['create token', 'Create token'],
  ['api key', 'API tokens'],
  ['keystore', 'Signing and secrets'],
  ['add secret', 'Add secret'],
  ['tester group', 'New tester group'],
  // What people come for, in their words and not in Oore's.
  ['testers', 'Testers'],
  ['beta', 'Testers'],
  ['feedback', 'Testers'],
  ['distribution', 'Testers'],
  ['google play', 'Store accounts'],
  ['app store connect', 'Store accounts'],
  ['p8', 'Store accounts'],
  ['firebase', 'Crashes'],
  ['crashlytics', 'Crashes'],
  ['mcp', 'AI and agents'],
  ['claude', 'AI and agents'],
  ['insights', 'Health'],
  ['flaky', 'Health'],
  ['workflows', 'Builds'],
  ['pipelines', 'Builds'],
  ['certificate', 'Signing and secrets'],
  ['environment variables', 'Signing and secrets'],
  ['sso', 'General'],
  ['repository', 'Git sources'],
  ['machine', 'Runners'],
  ['shop', 'FlutterShop'],
  ['flutter shop', 'FlutterShop'],
  ['ultra', 'mac-studio-m2-ultra'],
  ['builds', 'Builds'],
]

for (const [typed, wanted, where] of WANTED) {
  test(`"${typed}" finds ${wanted}`, () => {
    const found = search(typed)
    if (where === 'any') expect(found).toContain(wanted)
    else expect(found[0]).toBe(wanted)
  })
}

test('every settings page is there for "settings"', () => {
  const found = search('settings')
  for (const place of settingsFor('owner')) {
    expect(found).toContain(place.title)
  }
})

test('nobody is offered what their role may not do', () => {
  expect(verbsFor('qa_viewer')).toEqual([])
  expect(verbsFor(undefined)).toEqual([])
  expect(verbsFor('developer').map((verb) => verb.title)).toEqual([
    'Create token',
  ])
  expect(partsFor('qa_viewer')).toEqual([])
})

test('a name a letter or two off is still found', () => {
  const things = [...APPS.map((name) => item(name)), ...verbsFor('owner')]
  const close = (typed) => near(things, typed, 6).map((each) => each.title)
  expect(close('flutershop')[0]).toBe('FlutterShop')
  expect(close('flutetrshop')[0]).toBe('FlutterShop')
  expect(close('nativpay')[0]).toBe('NativePayments')
  expect(close('invtie')[0]).toBe('Invite user')
  // A short word has to be right, and nonsense is not close to anything.
  expect(close('fli')).toEqual([])
  expect(close('zzzzzzzz')).toEqual([])
})
