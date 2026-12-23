// Takes one browser through every page of a demo build at every size, then
// does what people do most. It fails on an error in the console, on a page
// wider than its window, and on a button nobody can reach.
//
//   node tools/browsers/browsers.ts <dist> <chromium|firefox|webkit> [pictures]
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
import { TASKS } from './tasks.ts'

const KINDS = { chromium, firefox, webkit }
const REST_MS = 500
/** Windows open at a time. A CI machine is slower with more. */
const LANES = 3
const WAIT_MS = 8000

const [dist, kind, pictures] = process.argv.slice(2)
if (
  !dist ||
  !(kind === 'chromium' || kind === 'firefox' || kind === 'webkit')
) {
  console.error(
    'node tools/browsers/browsers.ts <dist> <chromium|firefox|webkit> [pictures]',
  )
  process.exit(1)
}
if (pictures) mkdirSync(pictures, { recursive: true })

const wrong: Array<string> = []

/** What is outside the window with no way to scroll to it. */
function outside() {
  const width = document.documentElement.clientWidth
  const found: Array<string> = []
  if (document.documentElement.scrollWidth > width) found.push('the page')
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
  context.setDefaultTimeout(WAIT_MS)
  const page = await context.newPage()
  await page.goto(`${base}/login`)
  await page.getByRole('button', { name: 'Sign in' }).first().click()
  await page.waitForURL((url) => url.pathname !== '/login')
  await settled(page)
  return page
}

type Size = (typeof SIZES)[number]

/**
 * Runs `go` and notes what the page complained about while it did. A page
 * that is being left has its requests cut short, which WebKit and Firefox
 * call errors; what it says before the next one stands does not count.
 */
async function heard(page: Page, what: string, go: () => Promise<void>) {
  const says = (text: string) => wrong.push(`${what}: ${text}`)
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
    if (stands && request.resourceType() === 'script') {
      says(`${request.url()} did not arrive, ${request.failure()?.errorText}`)
    }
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

/**
 * A page fetches the code of the next one while it rests. Leaving before
 * that lands is an error to WebKit and Firefox, and it is ours, not the
 * page's.
 */
async function settled(page: Page) {
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(REST_MS)
  await page.waitForLoadState('networkidle')
}

/** Firefox gives up a visit when the page before it still had one. */
async function visit(page: Page, address: string) {
  await page.goto(address).catch(() => page.goto(address))
  await page.locator(':is(.page, .list, .empty):visible').first().waitFor()
  await settled(page)
}

async function look(browser: Browser, base: string, size: Size) {
  const page = await signedIn(browser, base, size)
  for (const path of PAGES) {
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
    })
  }
  await page.context().close()
}

async function perform(browser: Browser, base: string, size: Size) {
  const page = await signedIn(browser, base, size)
  for (const task of TASKS) {
    const what = `${size.width}x${size.height} ${task.name}`
    await heard(page, what, async () => {
      await visit(page, base + task.path)
      await task.act(page)
      await settled(page)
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
const rounds = [
  ...SIZES.map((size) => () => look(browser, base, size)),
  () => perform(browser, base, { width: 1280, height: 720 }),
  () => perform(browser, base, { width: 390, height: 844 }),
]
await Promise.all(
  Array.from({ length: LANES }, async () => {
    for (let next = rounds.shift(); next; next = rounds.shift()) await next()
  }),
)
await browser.close()
stop()

for (const it of wrong) console.error(it)
console.log(
  `${kind}: ${PAGES.length} pages at ${SIZES.length} sizes, ${TASKS.length} tasks on a desk and a phone, ${wrong.length} wrong`,
)
if (wrong.length > 0) process.exit(1)
