// Logos of the demo's apps. They are drawn here, because the demo has no
// daemon to serve a picture.
import type { ProjectLogo, ProjectLogoSource } from '@oore/client/models'
import { PROJECT_IDS } from '../seed'

const picture = (inside: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${inside}</svg>`,
  )}`

/** An app icon: a white drawing on two shades from the top to the foot. */
const icon = (top: string, foot: string, drawing: string) =>
  picture(
    `<linearGradient id="g" x2="0" y2="1"><stop stop-color="${top}"/><stop offset="1" stop-color="${foot}"/></linearGradient><path fill="url(#g)" d="M0 0h64v64H0z"/><g fill="#fff">${drawing}</g>`,
  )

const line = (d: string, width = 5) =>
  `<path d="${d}" fill="none" stroke="#fff" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`

const DRAWINGS = {
  bag: `<path d="M18 25h28l-2.4 21a4 4 0 0 1-4 3.5H24.4a4 4 0 0 1-4-3.5z"/>${line('M25 29v-7a7 7 0 0 1 14 0v7', 4)}`,
  card: '<path d="M18 19h28a5 5 0 0 1 5 5v3H13v-3a5 5 0 0 1 5-5zM13 33h38v8a5 5 0 0 1-5 5H18a5 5 0 0 1-5-5z"/>',
  wave: line('M12 27c7-8 13-8 20 0s13 8 20 0M12 40c7-8 13-8 20 0s13 8 20 0', 6),
  pin: '<path fill-rule="evenodd" d="M32 13c8 0 14 6 14 14 0 10-14 24-14 24S18 37 18 27c0-8 6-14 14-14zm0 8.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11z"/>',
  bolt: '<path d="M36 12 18 36h12l-2 16 18-24H34z"/>',
  heart:
    '<path d="M32 49S15 38 15 27a9 9 0 0 1 17-4 9 9 0 0 1 17 4c0 11-17 22-17 22z"/>',
  chat: '<path d="M32 16c10 0 17 6 17 13.5S42 43 32 43c-2 0-3.7-.2-5.4-.7L17 48l1.7-8C16 37.5 15 33.5 15 29.5 15 22 22 16 32 16z"/>',
  bars: '<path d="M16 34h8v14h-8zM28 25h8v23h-8zM40 16h8v32h-8z"/>',
  star: '<path d="m32 13 5.8 12.3 13.5 1.7-9.9 9.2 2.6 13.3L32 42.8 20 49.5l2.6-13.3L12.7 27l13.5-1.7z"/>',
  ring: '<path fill-rule="evenodd" d="M32 14a18 18 0 1 0 0 36 18 18 0 0 0 0-36zm0 10a8 8 0 1 1 0 16 8 8 0 0 1 0-16z"/>',
  leaf: '<path d="M48 16c2 20-6 32-20 32-4 0-7-1-9-3 4-9 11-15 19-18-9 1-17 5-22 12-2-13 10-23 32-23z"/>',
  bird: '<path d="M14 24c7 1 11 4 14 8 1-9 7-14 14-14 3 0 5 1 7 3l5 2-5 3c0 14-8 23-20 23-7 0-12-3-15-7 4 0 7-1 9-3-6-2-9-7-9-15z"/>',
}

/** The picture of the organization that owns the demo's repositories. */
const ACME = picture(
  '<path fill="#fff" d="M0 0h64v64H0z"/><path fill="#171717" d="M32 12 54 52H42L32 33 22 52H10z"/>',
)

const NAMED = new Map([
  [PROJECT_IDS.flutterShop, icon('#ff8a5c', '#e2502f', DRAWINGS.bag)],
  [PROJECT_IDS.nativePayments, icon('#33406b', '#141b36', DRAWINGS.card)],
  ['proj-solo', icon('#8cc7a1', '#3f8f68', DRAWINGS.bird)],
])

const SHADES: Array<[top: string, foot: string]> = [
  ['#27b0a5', '#0c7a78'],
  ['#4b5563', '#1f2937'],
  ['#5b8def', '#2f5fd0'],
  ['#f2b544', '#d98a1c'],
  ['#fb7185', '#d8395a'],
  ['#8d7bea', '#5d49c4'],
  ['#57ad6d', '#2b7a45'],
]
const MARKS = Object.values(DRAWINGS)

/** The large demo's apps: those in the stores have an icon of their own. */
const WITH_ICON = 60
const NUMBERED = /^proj-acme-(\d+)$/

function found(id: string): [ProjectLogoSource, string] | undefined {
  const named = NAMED.get(id)
  if (named) return ['app', named]
  if (id === PROJECT_IDS.internalAdmin) return ['repository', ACME]
  const index = Number(NUMBERED.exec(id)?.[1] ?? Number.NaN)
  if (Number.isNaN(index)) return undefined
  if (index >= WITH_ICON) return ['repository', ACME]
  const [top, foot] = SHADES[(index * 3) % SHADES.length]
  return ['app', icon(top, foot, MARKS[(index * 5 + 2) % MARKS.length])]
}

const uploaded = new Map<string, string>()

export const uploadDemoLogo = (id: string, image: string) =>
  uploaded.set(id, `data:image/png;base64,${image}`)

export const removeDemoLogo = (id: string) => uploaded.delete(id)

export function demoLogo(id: string): ProjectLogo | undefined {
  const own = uploaded.get(id)
  if (own) return { project_id: id, source: 'custom', url: own }
  const [source, url] = found(id) ?? []
  return source && url ? { project_id: id, source, url } : undefined
}
