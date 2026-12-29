// How this browser shows Oore: theme, accent, density, how times are written,
// and whether single keys act. A preference changes how much you see, never
// what is true. It lives in the browser and nowhere else.
import { createSignal } from 'solid-js'
import * as v from 'valibot'

const THEMES = ['system', 'light', 'dark'] as const
const DENSITIES = ['comfortable', 'compact'] as const
const ACCENTS = ['orange', 'blue', 'purple', 'pink', 'graphite'] as const
const TIMES = ['relative', 'clock'] as const

export type Theme = (typeof THEMES)[number]

const lookSchema = v.object({
  density: v.fallback(v.picklist(DENSITIES), 'comfortable'),
  times: v.fallback(v.picklist(TIMES), 'relative'),
  /** Single-key shortcuts, such as `j` and `g` then `b`. */
  keys: v.fallback(v.boolean(), true),
  /** The colour of the way forward. */
  accent: v.fallback(v.picklist(ACCENTS), 'orange'),
  /** What the sidebar lists. It was `apps` while the list was off at first. */
  listed: v.fallback(v.boolean(), true),
  machines: v.fallback(v.boolean(), false),
  /** The groups of the sidebar a person closed, by their name. */
  closed: v.fallback(v.array(v.string()), []),
  /** The sidebar is shut to icons, in a wide window and in a small one. */
  shut: v.fallback(v.boolean(), false),
  slim: v.fallback(v.boolean(), true),
  /** This browser says when a build you started ends. */
  tells: v.fallback(v.boolean(), false),
})

export type Look = v.InferOutput<typeof lookSchema>

/** `index.html` reads both keys before the first paint. */
const THEME_KEY = 'theme'
const LOOK_KEY = 'oore_appearance'

/** What was kept under `key`, or nothing where storage is blocked. */
export function kept(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function keep(key: string, value: string | undefined): void {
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
  root.dataset.still = ''
  setTimeout(() => delete root.dataset.still, 50)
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
