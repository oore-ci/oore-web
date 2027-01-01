// Takes two demo builds through the tour, screen by screen, in light and dark,
// and keeps the pictures as files, see `sheets.ts`. `page.ts` makes one page
// of them.
//
//   node tools/tour/tour.ts <dist before> <dist after> <pictures> [part/parts]
//
// With `2/3` it does the second of three parts, so that CI can run them side
// by side.
import { keepPictures } from './sheets.ts'
import { shoot } from './shoot.ts'
import { share, VIEWS } from './views.ts'

const [before, after, folder, which = '1/1'] = process.argv.slice(2)
const [part, parts] = which.split('/').map(Number)
if (!before || !after || !folder || !(part >= 1 && part <= parts)) {
  console.error(
    'node tools/tour/tour.ts <before> <after> <pictures> [part/parts]',
  )
  process.exit(1)
}

const views = share(VIEWS, part, parts)
if (views.length === 0) throw new Error(`Nothing to do in part ${which}`)
const [old, now] = await Promise.all([
  shoot(before, views),
  shoot(after, views),
])
await keepPictures(folder, views, { before: old, after: now })

const missing = views.filter(
  ({ name }) => !now.light.has(name) || !now.dark.has(name),
)
for (const { name } of missing) console.error(`Not there after: ${name}`)
console.log(
  `Part ${which}: ${views.length} of the ${VIEWS.length} screens in ${folder}`,
)
if (missing.length > 0) process.exit(1)
