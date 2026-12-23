// The choices the look settings offer. Apart from `look.ts`, which every
// page load runs, because only the settings and the command bar show them.
import { look, type Look, type Theme } from './look'

export const THEME_CHOICES = [
  { id: 'system', title: 'System' },
  { id: 'light', title: 'Light' },
  { id: 'dark', title: 'Dark' },
] satisfies Array<{ id: Theme; title: string }>

export const ACCENT_CHOICES = [
  { id: 'orange', title: 'Orange' },
  { id: 'blue', title: 'Blue' },
  { id: 'purple', title: 'Purple' },
  { id: 'pink', title: 'Pink' },
  { id: 'graphite', title: 'Graphite' },
] satisfies Array<{ id: Look['accent']; title: string }>

export const accentFrom = (text: string): Look['accent'] =>
  ACCENT_CHOICES.find((accent) => accent.id === text)?.id ?? 'orange'

export const DENSITY_CHOICES = [
  { id: 'comfortable', title: 'Comfortable' },
  { id: 'compact', title: 'Compact' },
] satisfies Array<{ id: Look['density']; title: string }>

export const TIME_CHOICES = [
  { id: 'relative', title: '5m ago' },
  { id: 'clock', title: '14:05' },
] satisfies Array<{ id: Look['times']; title: string }>

/** What the sidebar lists under its places, each of which can be left out. */
export const SIDE_CHOICES = [
  { id: 'apps', title: 'Apps' },
  { id: 'machines', title: 'Machines' },
] satisfies Array<{ id: 'apps' | 'machines'; title: string }>

export const sideLists = (): Array<string> =>
  SIDE_CHOICES.filter((list) => look()[list.id]).map((list) => list.id)
