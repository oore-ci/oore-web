// Takes one browser through every page of a demo build at every size, then
// does what people do most. It fails on an error in the console, on a page
// wider or taller than its window, and on a button nobody can reach.
//
//   node tools/browsers/browsers.ts <dist> <chromium|firefox|webkit> [pictures] [part/parts]
//
// With `2/3` it does the second of three parts, so that CI can run them side
// by side.
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import {
  chromium,
  firefox,
  webkit,
  type Browser,
  type Page,
  type Request,
} from 'playwright-core'
import { serve } from '../tour/serve.ts'
import { PAGES, SIZES } from './pages.ts'
import { done, settled, watch } from './settled.ts'
import { TASKS } from './tasks.ts'

const KINDS = { chromium, firefox, webkit }
/** Windows open at a time. A CI machine is slower with more. */
const LANES = 6
const WAIT_MS = 8000
/** The first page of a browser that has just started, on a slow machine. */
const FIRST_WAIT_MS = 30_000
/** GitHub shows no more than this of one step. */
const SHOWN = 10

const [dist, kind, pictures, share = '1/1'] = process.argv.slice(2)
const [part, parts] = share.split('/').map(Number)
if (
  !dist ||
  !(kind === 'chromium' || kind === 'firefox' || kind === 'webkit') ||
  !(part >= 1 && part <= parts)
) {
  console.error(
    'node tools/browsers/browsers.ts <dist> <chromium|firefox|webkit> [pictures] [part/parts]',
  )
  process.exit(1)
}
if (pictures) mkdirSync(pictures, { recursive: true })

const wrong: Array<string> = []
/** From then on a page only says that its browser was closed. */
let stopped = false

/** What is outside the window with no way to scroll to it. */
function outside() {
  const width = document.documentElement.clientWidth
  const found: Array<string> = []
  const { scrollWidth, scrollHeight, clientHeight } = document.documentElement
  // The panel is what scrolls, never the window.
  if (scrollWidth > width || scrollHeight > clientHeight) found.push('the page')
  const scrolls = (from: Element) => {
    for (let at = from.parentElement; at; at = at.parentElement) {
      if (/auto|scroll/.test(getComputedStyle(at).overflowX)) return true
    }
    return false
  }
  for (const it of document.querySelectorAll('button, a, input')) {
    const box = it.getBoundingClientRect()
    if (box.width === 0 || box.height === 0) continue
    if (getComputedStyle(it).visibility === 'hidden') continue
    if ((box.right > width + 1 || box.left < -1) && !scrolls(it)) {
      found.push(it.textContent?.trim() || it.outerHTML.slice(0, 80))
    }
  }
  return found
}

async function signedIn(browser: Browser, base: string, size: Size) {
  const context = await browser.newContext({ viewport: size })
  context.setDefaultTimeout(FIRST_WAIT_MS)
  const page = await context.newPage()
  await watch(page)
  await page.goto(`${base}/login`)
  await page.getByRole('button', { name: 'Sign in' }).first().click()
  await page.waitForURL((url) => url.pathname !== '/login')
  await done(page)
  context.setDefaultTimeout(WAIT_MS)
  return page
}

type Size = (typeof SIZES)[number]

/**
 * Runs `go` and notes what the page complained about while it did. A page
 * that is being left has its requests cut short, which WebKit and Firefox
 * call errors; what it says before the next one stands does not count.
 */
async function heard(page: Page, what: string, go: () => Promise<void>) {
  const says = (text: string) => {
    if (!stopped) wrong.push(`${what}: ${text}`)
  }
  let stands = false
  const onStands = () => {
    stands = true
  }
  const onError = (error: Error) => {
    if (stands) says(error.message)
  }
  const onConsole = (message: { type: () => string; text: () => string }) => {
    if (stands && message.type() === 'error') says(message.text())
  }
  const onLost = (request: Request) => {
    if (stands) says(`${request.url()} ${request.failure()?.errorText}`)
  }
  page.once('domcontentloaded', onStands)
  page.on('requestfailed', onLost)
  page.on('pageerror', onError)
  page.on('console', onConsole)
  try {
    await go()
  } catch (error) {
    says(error instanceof Error ? error.message.split('\n')[0] : 'failed')
  }
  page.off('domcontentloaded', onStands)
  page.off('requestfailed', onLost)
  page.off('pageerror', onError)
  page.off('console', onConsole)
}

/** Firefox gives up a visit when the page before it still had one. */
async function visit(page: Page, address: string) {
  await page.goto(address).catch(() => page.goto(address))
  await page.locator(':is(.page, .list, .empty):visible').first().waitFor()
  await settled(page)
}

async function look(
  browser: Browser,
  base: string,
  size: Size,
  pages: typeof PAGES,
) {
  const page = await signedIn(browser, base, size)
  for (const path of pages) {
    const what = `${size.width}x${size.height} ${path}`
    await heard(page, what, async () => {
      await visit(page, base + path)
      for (const it of await page.evaluate(outside)) {
        wrong.push(`${what}: ${it} is outside the window`)
      }
      if (pictures) {
        const name = `${size.width}${path.replaceAll(/\W+/g, '-')}.png`
        await page.screenshot({ path: join(pictures, name) })
      }
      await done(page)
    })
  }
  await page.context().close()
}

async function perform(
  browser: Browser,
  base: string,
  size: Size,
  tasks: typeof TASKS,
) {
  const page = await signedIn(browser, base, size)
  for (const task of tasks) {
    const what = `${size.width}x${size.height} ${task.name}`
    await heard(page, what, async () => {
      await visit(page, base + task.path)
      await task.act(page)
      await done(page)
    })
  }
  await page.context().close()
}

const { base, stop } = await serve(dist)
const browser = await KINDS[kind].launch(
  process.env.CHROME && kind === 'chromium'
    ? { executablePath: process.env.CHROME }
    : {},
)
const inFour = <T>(all: Array<T>) => {
  const each = Math.ceil(all.length / 4)
  return [0, 1, 2, 3].map((at) => all.slice(at * each, (at + 1) * each))
}
// What takes longest comes first, so that no lane is left with it at the end.
const every = [
  ...[
    { width: 1280, height: 720 },
    { width: 390, height: 844 },
  ].flatMap((size) =>
    inFour(TASKS).map((tasks) => () => perform(browser, base, size, tasks)),
  ),
  ...SIZES.flatMap((size) =>
    inFour(PAGES).map((pages) => () => look(browser, base, size, pages)),
  ),
]
const all = every.length
const rounds = every.filter((_, at) => at % parts === part - 1)
const count = rounds.length
if (count === 0) throw new Error(`Nothing to do in part ${share}`)
try {
  await Promise.all(
    Array.from({ length: LANES }, async () => {
      for (let next = rounds.shift(); next; next = rounds.shift()) await next()
    }),
  )
} catch (error) {
  // Such as a sign-in that is not there. What was found before is still told.
  const why = error instanceof Error ? error.message.split('\n')[0] : 'failed'
  wrong.push(`Stopped early: ${why}`)
  stopped = true
}
await browser.close()
stop()

for (const it of wrong) console.error(it)
if (process.env.GITHUB_ACTIONS) {
  // Shown on the pull request, so that nobody has to read the log.
  for (const it of wrong.slice(0, SHOWN)) {
    console.log(`::error title=${kind}::${it.replaceAll(/\s+/g, ' ')}`)
  }
}
console.log(
  `${kind}, part ${share}: ${count} of the ${all} rounds, ${wrong.length} wrong`,
)
if (wrong.length > 0) process.exit(1)
