// Draws one page that compares two demo builds, screen by screen, in light
// and dark. The page holds its pictures, so it opens from anywhere. With a
// folder it also keeps the pictures as files, see `sheets.ts`.
//
//   node tools/tour/tour.ts <dist before> <dist after> <page.html> [pictures]
import { readFileSync, writeFileSync } from 'node:fs'
import { keepPictures } from './sheets.ts'
import { shoot, type Theme } from './shoot.ts'
import { VIEWS } from './views.ts'

const [before, after, out, folder] = process.argv.slice(2)
if (!before || !after || !out) {
  console.error(
    'node tools/tour/tour.ts <before> <after> <page.html> [pictures]',
  )
  process.exit(1)
}

const [old, now] = await Promise.all([shoot(before), shoot(after)])

const picture = (shot: Buffer | undefined) =>
  shot && `data:image/png;base64,${shot.toString('base64')}`

const views = VIEWS.map(({ name, note }) => {
  const pair = (theme: Theme) => ({
    before: picture(old[theme].get(name)),
    after: picture(now[theme].get(name)),
  })
  return { name, note, light: pair('light'), dark: pair('dark') }
})

if (folder) await keepPictures(folder, views)

const missing = views.filter((view) => !view.light.after || !view.dark.after)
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
