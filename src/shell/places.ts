// Every place the sidebar and the command bar can take you. A place appears here
// in the same change that adds its screen, so no link leads to nothing.
import type { UserRole } from '@oore/client/models'
import { look } from '../data/look'
import { isTester } from '../data/permissions'

export interface Place {
  title: string
  href: string
}

// After Apps they follow the work: build, test, release, watch. An app's tabs
// have the same names in the same order, so one is learned with the other.
const PLACES: Array<{ place: Place; team?: boolean }> = [
  { place: { title: 'Home', href: '/' } },
  { place: { title: 'Apps', href: '/apps' } },
  { place: { title: 'Builds', href: '/builds' } },
  { place: { title: 'Testers', href: '/testers' }, team: true },
  { place: { title: 'Releases', href: '/releases' }, team: true },
  { place: { title: 'Health', href: '/health' }, team: true },
  { place: { title: 'Approvals', href: '/approvals' }, team: true },
  ...(import.meta.env.DEV
    ? [{ place: { title: 'Kit', href: '/kit' }, team: true }]
    : []),
]

/** A tester installs builds; how the team is doing is not their page. */
export function placesFor(role: UserRole | undefined): Array<Place> {
  return PLACES.filter((entry) => !entry.team || !isTester(role)).map(
    ({ place }) =>
      isTester(role) && place.href === '/'
        ? { ...place, title: 'Install' }
        : place,
  )
}

/** Whether the sidebar lists the apps themselves, unless a person left them out. */
export const listsApps = (role: UserRole | undefined): boolean =>
  look().listed && !isTester(role)

/** What is a person's own, in the menu under their name. */
export const MINE: ReadonlyArray<Place> = [
  { title: 'My notifications', href: '/account/notifications' },
  { title: 'Preferences', href: '/account/preferences' },
]

/** The office screen, in the menu under a person's name. */
export const WALL: Place = { title: 'Office wall', href: '/wall' }

export function wallFor(role: UserRole | undefined): Array<Place> {
  return isTester(role) ? [] : [WALL]
}

/**
 * Who a settings page is for: people who run builds, who run Oore, or who
 * own it.
 */
type Audience = 'operators' | 'admins' | 'owners'

interface Setting {
  place: Place
  for: Audience
}

/** The settings pages, under what they are about. */
const SETTINGS: ReadonlyArray<{ title?: string; pages: Array<Setting> }> = [
  {
    // The workspace itself, right under "Settings".
    pages: [
      {
        place: { title: 'General', href: '/settings/general' },
        for: 'admins',
      },
      {
        place: { title: 'Notifications', href: '/settings/notifications' },
        for: 'admins',
      },
    ],
  },
  {
    // What Oore signs in to, and what signs in to Oore.
    title: 'Connections',
    pages: [
      {
        place: { title: 'Git sources', href: '/settings/sources' },
        for: 'admins',
      },
      {
        place: { title: 'Store accounts', href: '/settings/store-accounts' },
        for: 'admins',
      },
      {
        place: { title: 'Signing and secrets', href: '/settings/secrets' },
        for: 'admins',
      },
      {
        place: { title: 'AI and agents', href: '/settings/agents' },
        for: 'admins',
      },
      {
        place: { title: 'API tokens', href: '/settings/api-tokens' },
        for: 'operators',
      },
    ],
  },
  {
    title: 'People',
    pages: [
      {
        place: { title: 'Users', href: '/settings/users' },
        for: 'admins',
      },
      {
        place: { title: 'Audit log', href: '/settings/audit-log' },
        for: 'admins',
      },
    ],
  },
  {
    title: 'Machines',
    pages: [
      {
        place: { title: 'Runners', href: '/settings/runners' },
        for: 'operators',
      },
      {
        place: { title: 'Storage', href: '/settings/artifacts' },
        for: 'admins',
      },
      {
        place: { title: 'Updates', href: '/settings/updates' },
        for: 'owners',
      },
    ],
  },
]

const FEW_PAGES = 3

/** The settings pages a role may open, in their groups. */
export function settingGroups(
  role: UserRole | undefined,
): Array<{ title?: string; places: Array<Place> }> {
  const admin = role === 'owner' || role === 'admin'
  const operator = admin || role === 'developer'
  const sees = { operators: operator, admins: admin, owners: role === 'owner' }
  const groups = SETTINGS.map((group) => ({
    title: group.title,
    places: group.pages
      .filter((page) => sees[page.for])
      .map((page) => page.place),
  })).filter((group) => group.places.length > 0)
  const places = groups.flatMap((group) => group.places)
  // So few need no headings between them.
  return places.length > FEW_PAGES || places.length === 0
    ? groups
    : [{ title: undefined, places }]
}

/**
 * Settings pages sit in one menu, each one click away; there is no page
 * in between. A role sees the ones it may open.
 */
export const settingsFor = (role: UserRole | undefined): Array<Place> =>
  settingGroups(role).flatMap((group) => group.places)

/** Whether an address is a place, or something under it. */
export const isHere = (path: string, href: string): boolean =>
  path === href || (href !== '/' && path.startsWith(`${href}/`))
