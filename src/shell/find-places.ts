// What people type for a place, and what they come to do there. Only the
// command bar reads this, so it loads with it.
import type { UserRole } from '@oore/client/models'
import { can, isTester } from '../data/permissions'
import type { Found } from '../data/find'
import { settingsFor } from './places'

const NAMES = new Map([
  ['/', 'home overview dashboard attention start'],
  ['/apps', 'projects'],
  ['/builds', 'jobs runs ci'],
  ['/releases', 'rollout stores deploy ship publish halt'],
  ['/insights', 'analytics metrics statistics slow flaky duration'],
  ['/approvals', 'approve review requests'],
  ['/wall', 'office screen tv dashboard'],
  ['/account', 'profile me password preferences sessions passkey'],
  ['/settings/general', 'address url external access ai https name'],
  ['/settings/updates', 'upgrade version changelog'],
  ['/settings/runners', 'machines mac linux agents workers'],
  ['/settings/sources', 'github gitlab git repository integrations'],
  ['/settings/artifacts', 'retention cleanup artifacts disk space'],
  [
    '/settings/secrets',
    'rotate keys tokens signing certificate p8 keystore environment variables',
  ],
  ['/settings/notifications', 'slack email webhook discord alerts channels'],
  ['/settings/testers', 'qa beta distribution'],
  ['/settings/users', 'people team members roles access permissions'],
  ['/settings/api-tokens', 'api keys pat automation'],
  ['/settings/audit-log', 'history who activity events'],
])

/** Typed alone, it means every one of them. */
const SETTINGS = 'settings preferences configuration'

/** Other names of the place at `href`. */
export const namesOf = (href: string): string =>
  `${NAMES.get(href) ?? ''} ${href.startsWith('/settings/') ? SETTINGS : ''}`

/** Parts of a place that people look for by their own name. */
export function partsFor(role: UserRole | undefined): Array<Found> {
  const parts: Array<Found> = [
    {
      id: 'part:failed',
      title: 'Failed builds',
      href: '/builds?show=failed',
      names: 'broken red errors',
    },
    {
      id: 'part:mine',
      title: 'My builds',
      href: '/builds?show=mine',
      names: 'mine',
    },
    {
      id: 'part:health',
      title: 'Store health',
      of: 'Insights',
      href: '/insights?tab=stores',
      names: 'crash crashes crashlytics anr anrs vitals hangs stability',
    },
  ]
  return isTester(role) ? [] : parts
}

interface Verb {
  title: string
  /** Other words for the doing. */
  names: string
  /** Other words for the thing: they do not outrank the place it is in. */
  also: string
  /** The page that has the sheet. */
  page: string
  /** What the page is asked to open; the page itself has it otherwise. */
  add?: string
  may: (role: UserRole | undefined) => boolean
}

const opens = (href: string) => (role: UserRole | undefined) =>
  settingsFor(role).some((place) => place.href === href)

const VERBS: ReadonlyArray<Verb> = [
  {
    title: 'Add app',
    names: 'new create',
    also: 'project repository',
    page: '/apps',
    add: '1',
    may: (role) => can(role, 'projects:write'),
  },
  {
    title: 'Invite user',
    names: 'add new',
    also: 'person people member colleague teammate developer tester',
    page: '/settings/users',
    add: '1',
    may: opens('/settings/users'),
  },
  {
    title: 'Add runner',
    names: 'new connect',
    also: 'machine mac linux',
    page: '/settings/runners',
    may: (role) => can(role, 'runners:write'),
  },
  {
    title: 'Create token',
    names: 'new add',
    also: 'api key',
    page: '/settings/api-tokens',
    add: '1',
    may: opens('/settings/api-tokens'),
  },
  {
    title: 'Add secret',
    names: 'new create',
    also: 'environment variable password',
    page: '/settings/secrets',
    add: 'secret',
    may: opens('/settings/secrets'),
  },
  {
    title: 'Add store key',
    names: 'new',
    also: 'app store connect google play p8 service account',
    page: '/settings/secrets',
    add: 'key',
    may: opens('/settings/secrets'),
  },
  {
    title: 'New tester group',
    names: 'add create',
    also: 'testers beta',
    page: '/settings/testers',
    add: '1',
    may: opens('/settings/testers'),
  },
  {
    title: 'Add notification channel',
    names: 'new create',
    also: 'slack email webhook discord alert',
    page: '/settings/notifications',
    add: '1',
    may: opens('/settings/notifications'),
  },
]

export const ADD_APP = 'verb:Add app'

/** What a person may start here. Each opens its page with the sheet open. */
export function verbsFor(role: UserRole | undefined): Array<Found> {
  return VERBS.filter((verb) => verb.may(role)).map((verb) => ({
    id: `verb:${verb.title}`,
    title: verb.title,
    names: verb.names,
    also: verb.also,
    href: verb.add ? `${verb.page}?add=${verb.add}` : verb.page,
  }))
}
