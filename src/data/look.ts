// How this browser shows Oore: theme, accent, density, how times are written,
// and whether single keys act. A preference changes how much you see, never
// what is true. It lives in the browser and nowhere else.
import { createSignal } from 'solid-js'
import * as v from 'valibot'

const THEMES = ['system', 'light', 'dark'] as const
const DENSITIES = ['comfortable', 'compact'] as const
const ACCENTS = ['blue', 'purple', 'pink', 'graphite'] as const
const TIMES = ['relative', 'clock'] as const

export type Theme = (typeof THEMES)[number]

const lookSchema = v.object({
  density: v.fallback(v.picklist(DENSITIES), 'comfortable'),
  times: v.fallback(v.picklist(TIMES), 'relative'),
  /** Single-key shortcuts, such as `j` and `g` then `b`. */
  keys: v.fallback(v.boolean(), true),
  /** The colour of what is selected and of the way forward. */
  accent: v.fallback(v.picklist(ACCENTS), 'blue'),
  /** What the sidebar lists under its places. */
  apps: v.fallback(v.boolean(), true),
  machines: v.fallback(v.boolean(), true),
  /** This browser says when a build you started ends. */
  tells: v.fallback(v.boolean(), false),
})

export type Look = v.InferOutput<typeof lookSchema>

/** `index.html` reads both keys before the first paint. */
const THEME_KEY = 'theme'
const LOOK_KEY = 'oore_look'

/** What was kept under `key`, or nothing where storage is blocked. */
function kept(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function keep(key: string, value: string | undefined): void {
  try {
    if (value === undefined) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    // Storage is blocked: the choice lasts until the page closes.
  }
}

/** Anything unreadable falls back to how Oore looks to begin with. */
export function lookFrom(text: string | null): Look {
  const found = v.safeParse(
    v.pipe(v.string(), v.parseJson(), lookSchema),
    text ?? '{}',
  )
  return found.success ? found.output : v.parse(lookSchema, {})
}

export function themeFrom(text: string | null): Theme {
  return THEMES.find((theme) => theme === text) ?? 'system'
}

const [look, putLook] = createSignal(lookFrom(kept(LOOK_KEY)))
const [theme, putTheme] = createSignal(themeFrom(kept(THEME_KEY)))

export { look, theme }

function draw(next: Look): void {
  const { dataset } = document.documentElement
  dataset.density = next.density
  dataset.accent = next.accent
  dataset.keys = next.keys ? 'on' : 'off'
}

export function setLook(change: Partial<Look>): void {
  putLook((now) => {
    const next = { ...now, ...change }
    keep(LOOK_KEY, JSON.stringify(next))
    draw(next)
    return next
  })
}

function paint(next: Theme): void {
  const root = document.documentElement
  if (next === 'system') delete root.dataset.theme
  else root.dataset.theme = next
  // The browser's own bar follows the page, not the system.
  const metas = document.querySelectorAll<HTMLMetaElement>(
    'meta[name="theme-color"]',
  )
  for (const meta of metas) {
    const own = meta.dataset.theme
    if (next === 'system') meta.media = `(prefers-color-scheme: ${own})`
    else meta.media = own === next ? 'all' : 'not all'
  }
}

export function setTheme(next: Theme): void {
  keep(THEME_KEY, next === 'system' ? undefined : next)
  paint(next)
  putTheme(next)
}

/** Another tab changed how Oore looks: this one follows. */
export function followLook(): () => void {
  const read = (event: StorageEvent) => {
    if (event.key === THEME_KEY) {
      const next = themeFrom(event.newValue)
      paint(next)
      putTheme(next)
    }
    if (event.key === LOOK_KEY) {
      const next = lookFrom(event.newValue)
      draw(next)
      putLook(next)
    }
  }
  addEventListener('storage', read)
  return () => removeEventListener('storage', read)
}

export const THEME_CHOICES = [
  { id: 'system', title: 'System' },
  { id: 'light', title: 'Light' },
  { id: 'dark', title: 'Dark' },
] satisfies Array<{ id: Theme; title: string }>

export const ACCENT_CHOICES = [
  { id: 'blue', title: 'Blue' },
  { id: 'purple', title: 'Purple' },
  { id: 'pink', title: 'Pink' },
  { id: 'graphite', title: 'Graphite' },
] satisfies Array<{ id: Look['accent']; title: string }>

export const accentFrom = (text: string): Look['accent'] =>
  ACCENTS.find((accent) => accent === text) ?? 'blue'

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
