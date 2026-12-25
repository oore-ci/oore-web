// Keeps the tour as picture files: every screenshot on its own in `single`,
// and in `sheets` one picture for each view, before beside after.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { openBrowser, type Theme } from './shoot.ts'
import { VIEWS } from './views.ts'

interface Pair {
  before: string | undefined
  after: string | undefined
}
interface Compared extends Record<Theme, Pair> {
  name: string
}

const THEMES: Array<Theme> = ['dark', 'light']
const PHONES = new Set(
  VIEWS.filter((view) => view.size === 'phone' || view.size === 'small').map(
    (view) => view.name,
  ),
)
/** Sharp text without a picture that is too heavy to open. */
const SHARP = 2

const STYLE = `
  body { margin: 0; width: max-content; padding: 24px; background: #7d7f85;
    color: #fff; font: 600 15px/1.4 system-ui, sans-serif; }
  main { display: grid; grid-template-columns: repeat(2, max-content); gap: 20px; }
  main.phone { grid-template-columns: repeat(4, max-content); }
  figure { margin: 0; }
  figcaption { margin-bottom: 8px; }
  img, p { display: block; width: 960px; margin: 0; border-radius: 6px; }
  .phone :is(img, p) { width: 390px; }
  p { padding: 40px 0; text-align: center; background: #6a6c72; }
`

const figure = (theme: Theme, when: keyof Pair, picture?: string) => {
  const title = `${when === 'before' ? 'Before' : 'After'}, ${theme}`
  const shown = picture ? `<img src="${picture}">` : '<p>Did not exist</p>'
  return `<figure><figcaption>${title}</figcaption>${shown}</figure>`
}

const sheet = (view: Compared) => {
  const figures = THEMES.flatMap((theme) => [
    figure(theme, 'before', view[theme].before),
    figure(theme, 'after', view[theme].after),
  ])
  const kind = PHONES.has(view.name) ? 'phone' : 'desk'
  return `<style>${STYLE}</style><main class="${kind}">${figures.join('')}</main>`
}

/** "Builds, filter" is "builds-filter" as a file. */
const fileName = (name: string) =>
  name
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, '-')
    .replaceAll(/^-|-$/g, '')

export async function keepPictures(folder: string, views: Array<Compared>) {
  const single = join(folder, 'single')
  const sheets = join(folder, 'sheets')
  mkdirSync(single, { recursive: true })
  mkdirSync(sheets, { recursive: true })
  const browser = await openBrowser()
  try {
    const page = await browser.newPage({ deviceScaleFactor: SHARP })
    for (const [at, view] of views.entries()) {
      const name = `${String(at + 1).padStart(2, '0')}-${fileName(view.name)}`
      for (const theme of THEMES) {
        for (const when of ['before', 'after'] as const) {
          const [, data] = view[theme][when]?.split(',') ?? []
          if (!data) continue
          writeFileSync(
            join(single, `${name}-${theme}-${when}.png`),
            Buffer.from(data, 'base64'),
          )
        }
      }
      await page.setContent(sheet(view))
      await page
        .locator('body')
        .screenshot({ path: join(sheets, `${name}.png`) })
    }
  } finally {
    await browser.close()
  }
}
