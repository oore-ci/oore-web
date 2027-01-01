// Draws one page that compares the two builds of the tour. The page holds its
// pictures, so it opens from anywhere.
//
//   node tools/tour/page.ts <single pictures> <page.html>
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pictureName, THEMES, type Theme, type When } from './names.ts'
import { VIEWS } from './views.ts'

const [folder, out] = process.argv.slice(2)
if (!folder || !out) {
  console.error('node tools/tour/page.ts <single pictures> <page.html>')
  process.exit(1)
}

const views = VIEWS.map(({ name, note }) => {
  const picture = (theme: Theme, when: When) => {
    const file = join(folder, pictureName(name, theme, when))
    return existsSync(file)
      ? `data:image/png;base64,${readFileSync(file, 'base64')}`
      : undefined
  }
  const pair = (theme: Theme) => ({
    before: picture(theme, 'before'),
    after: picture(theme, 'after'),
  })
  return { name, note, light: pair('light'), dark: pair('dark') }
})

// Every part of the tour has to be in here.
const missing = views.filter((view) =>
  THEMES.some((theme) => !view[theme].after),
)
for (const { name } of missing) console.error(`Not there after: ${name}`)

const page = readFileSync(new URL('page.html', import.meta.url), 'utf8')
writeFileSync(
  out,
  page.replace('__VIEWS__', () =>
    JSON.stringify(views).replaceAll('<', '\\u003c'),
  ),
)
console.log(`${views.length} screens in ${out}`)
if (missing.length > 0) process.exit(1)
