// The drawing of any address: its place's own, or a pin.
import { isHere } from './places'
import { PLACE_ICONS } from './place-icons'
import { PIN_ICON, SETTINGS_ICONS } from './settings-icons'

/** What is a person's own has no row in the sidebar to take one from. */
const MINE_ICONS = new Map([
  ['/account/notifications', SETTINGS_ICONS.get('/settings/notifications')],
  [
    '/account/preferences',
    'M3 7H6M3 17H9M18 17L21 17M15 7L21 7M6 7a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M9 17a3 3 0 1 0 6 0a3 3 0 1 0 -6 0',
  ],
  [
    'leave',
    'M14 4H8C6 4 5 5 5 7V17C5 19 6 20 8 20H14M10 12H21M21 12L17.5 8.5M21 12L17.5 15.5',
  ],
])

export const iconOf = (href: string): string => {
  const own = MINE_ICONS.get(href)
  if (own) return own
  const path = href.split('?')[0]
  const at = (icons: Map<string, string>) =>
    [...icons].find(([place]) => place !== '/' && isHere(path, place))?.[1]
  return path === '/'
    ? (PLACE_ICONS.get('/') ?? '')
    : (at(SETTINGS_ICONS) ?? at(PLACE_ICONS) ?? PIN_ICON)
}
