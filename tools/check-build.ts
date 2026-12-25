// Checks a production build against the budget and the contracts the new
// app has to keep. Run after `bun run build`; `make build-web` does both.
//
//   bun tools/check-build.ts          a production build
//   bun tools/check-build.ts --demo   a demo build, where the dataset is expected
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import * as v from 'valibot'

const app = fileURLToPath(new URL('../', import.meta.url))
const dist = `${app}dist/`
const demo = process.argv.includes('--demo')

const json = <TSchema extends v.GenericSchema>(path: string, schema: TSchema) =>
  v.parse(v.pipe(v.string(), v.parseJson(), schema), readFileSync(path, 'utf8'))

const gzipKb = (path: string) => gzipSync(readFileSync(path)).length / 1024

const failures: Array<string> = []
const fail = (line: string) => failures.push(line)

const budget = json(
  `${app}budget.json`,
  v.object({
    runtime: v.array(v.string()),
    entryGzipKb: v.number(),
    stylesheetGzipKb: v.number(),
  }),
)

// A runtime dependency is a decision, made by editing budget.json.
const { dependencies } = json(
  `${app}package.json`,
  v.object({ dependencies: v.record(v.string(), v.string()) }),
)
for (const name of Object.keys(dependencies)) {
  if (!budget.runtime.includes(name)) {
    fail(`"${name}" is a runtime dependency that budget.json does not allow.`)
  }
}
for (const name of budget.runtime) {
  if (!(name in dependencies)) {
    fail(
      `"${name}" is listed in budget.json but is not in package.json dependencies.`,
    )
  }
}

if (!existsSync(`${dist}index.html`)) {
  console.error('No build found. Run `bun run build` first.')
  process.exit(1)
}

// The daemon serves this folder as is, also where there is no internet: the
// page may load nothing from another origin.
const page = readFileSync(`${dist}index.html`, 'utf8')
for (const [tag, url] of page.matchAll(
  /<[^>]+\s(?:src|href)="([^"]+)"[^>]*>/g,
)) {
  // The canonical link names the hosted address; nothing is fetched from it.
  if (url && !url.startsWith('/') && !tag.includes('rel="canonical"')) {
    fail(`index.html loads "${url}". Everything must come from this origin.`)
  }
}

// What the first paint downloads: the entry and everything it imports
// without waiting.
const manifest = json(
  `${dist}.vite/manifest.json`,
  v.record(
    v.string(),
    v.object({
      file: v.string(),
      isEntry: v.optional(v.boolean()),
      imports: v.optional(v.array(v.string())),
    }),
  ),
)
const first = new Set<string>()
const collect = (key: string) => {
  const chunk = manifest[key]
  if (!chunk || first.has(chunk.file)) return
  first.add(chunk.file)
  for (const next of chunk.imports ?? []) collect(next)
}
for (const [key, chunk] of Object.entries(manifest)) {
  if (chunk.isEntry) collect(key)
}
// The entry names every other file, so each change to the app renames it. A
// file that imports it is renamed too, and downloaded again for nothing.
const entries = Object.keys(manifest).filter((key) => manifest[key]?.isEntry)
const tied = Object.values(manifest).filter((chunk) =>
  chunk.imports?.some((key) => entries.includes(key)),
)
if (tied.length > 0) {
  fail(
    `${tied.length} files import the entry. Add what they need from it to the "first" group in vite.config.ts.`,
  )
}
// Files that import each other can run before what they need has. Joining
// small ones, as vite.config.ts does, can bring that about.
const reaches = (from: string, seen = new Set<string>()): Set<string> => {
  for (const next of manifest[from]?.imports ?? []) {
    if (seen.has(next)) continue
    seen.add(next)
    reaches(next, seen)
  }
  return seen
}
const circular = Object.keys(manifest).filter((key) => reaches(key).has(key))
if (circular.length > 0) {
  fail(
    `${circular.length} files import each other. Another entriesAwareMergeThreshold in vite.config.ts parts them.`,
  )
}
const entryKb = [...first].reduce(
  (total, file) => total + gzipKb(`${dist}${file}`),
  0,
)
if (entryKb > budget.entryGzipKb) {
  fail(
    `The first paint downloads ${entryKb.toFixed(1)} kB of script (gzip); the budget is ${budget.entryGzipKb} kB.`,
  )
}

// One stylesheet.
const assets = readdirSync(`${dist}assets`)
const stylesheets = assets.filter((file) => file.endsWith('.css'))
if (stylesheets.length !== 1) {
  fail(`Expected one stylesheet, found ${stylesheets.length}.`)
}
const styleKb = stylesheets.reduce(
  (total, file) => total + gzipKb(`${dist}assets/${file}`),
  0,
)
if (styleKb > budget.stylesheetGzipKb) {
  fail(
    `The stylesheet is ${styleKb.toFixed(1)} kB (gzip); the budget is ${budget.stylesheetGzipKb} kB.`,
  )
}

// Demo mode stays out of production: neither the dataset nor the request
// interceptor may be in a build people install.
const DEMO_MARKERS = ['demo-00000000-0000-0000-0000-000000000001', 'msw/']
const withDemo = assets
  .filter((file) => file.endsWith('.js'))
  .filter((file) => {
    const code = readFileSync(`${dist}assets/${file}`, 'utf8')
    return DEMO_MARKERS.some((marker) => code.includes(marker))
  })
if (!demo && withDemo.length > 0) {
  fail(`Demo code is in the production build: ${withDemo.join(', ')}.`)
}
if (demo && withDemo.length === 0) {
  fail('This is a demo build, but the demo dataset is not in it.')
}

if (failures.length > 0) {
  for (const line of failures) console.error(`✗ ${line}`)
  process.exit(1)
}
console.log(
  `✓ ${Object.keys(dependencies).length} of ${budget.runtime.length} runtime dependencies · first paint ${entryKb.toFixed(1)} of ${budget.entryGzipKb} kB · stylesheet ${styleKb.toFixed(1)} of ${budget.stylesheetGzipKb} kB · ${demo ? 'demo build' : 'no demo code'}`,
)
