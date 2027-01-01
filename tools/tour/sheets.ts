// Keeps the tour as picture files: every screenshot on its own in `single`,
// and in `sheets` one picture for each view, before beside after.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  fileName,
  pictureName,
  THEMES,
  type Theme,
  type When,
} from './names.ts'
import { openBrowser } from './shoot.ts'
import { VIEWS, type View } from './views.ts'

type Shots = Record<When, Record<Theme, Map<string, Buffer>>>

const PHONES = new Set(
  VIEWS.filter((view) => view.size === 'phone' || view.size === 'small').map(
    (view) => view.name,
  ),
)
/** Sheets drawn at a time. */
const LANES = 3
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

const figure = (theme: Theme, when: When, picture?: Buffer) => {
  const title = `${when === 'before' ? 'Before' : 'After'}, ${theme}`
  const shown = picture
    ? `<img src="data:image/png;base64,${picture.toString('base64')}">`
    : '<p>Did not exist</p>'
  return `<figure><figcaption>${title}</figcaption>${shown}</figure>`
}

const sheet = (name: string, shots: Shots) => {
  const figures = THEMES.flatMap((theme) => [
    figure(theme, 'before', shots.before[theme].get(name)),
    figure(theme, 'after', shots.after[theme].get(name)),
  ])
  const kind = PHONES.has(name) ? 'phone' : 'desk'
  return `<style>${STYLE}</style><main class="${kind}">${figures.join('')}</main>`
}

export async function keepPictures(
  folder: string,
  views: Array<View>,
  shots: Shots,
) {
  const single = join(folder, 'single')
  const sheets = join(folder, 'sheets')
  mkdirSync(single, { recursive: true })
  mkdirSync(sheets, { recursive: true })
  const left = views.map(({ name }) => name)
  const lane = async () => {
    const browser = await openBrowser()
    try {
      const page = await browser.newPage({ deviceScaleFactor: SHARP })
      for (let name = left.shift(); name; name = left.shift()) {
        for (const theme of THEMES) {
          for (const when of ['before', 'after'] as const) {
            const data = shots[when][theme].get(name)
            if (!data) continue
            writeFileSync(join(single, pictureName(name, theme, when)), data)
          }
        }
        await page.setContent(sheet(name, shots))
        await page
          .locator('body')
          .screenshot({ path: join(sheets, `${fileName(name)}.png`) })
      }
    } finally {
      await browser.close()
    }
  }
  await Promise.all(Array.from({ length: LANES }, lane))
}
