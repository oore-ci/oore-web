// Takes one build of the demo through every view of the tour.
import { existsSync, statSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'
import { chromium, type Browser, type Page } from 'playwright-core'
import { VIEWS, type View } from './views.ts'

const SIZES = {
  desk: { width: 1440, height: 900 },
  phone: { width: 390, height: 844 },
  wall: { width: 1920, height: 1080 },
}
const TYPES = new Map([
  ['.css', 'text/css'],
  ['.html', 'text/html'],
  ['.js', 'text/javascript'],
  ['.json', 'application/json'],
  ['.svg', 'image/svg+xml'],
  ['.woff2', 'font/woff2'],
])
/** Long enough for the demo to answer and the page to come to rest. */
const REST_MS = 1200
const WAIT_MS = 4000

export type Theme = 'light' | 'dark'

/** Serves a build as a single page app and resolves its address. */
async function serve(dist: string) {
  const server = createServer(async ({ url = '/' }, response) => {
    const { pathname } = new URL(url, 'http://localhost')
    const wanted = join(dist, normalize(pathname))
    const file =
      existsSync(wanted) && statSync(wanted).isFile()
        ? wanted
        : join(dist, 'index.html')
    response.setHeader(
      'content-type',
      TYPES.get(extname(file)) ?? 'application/octet-stream',
    )
    response.end(await readFile(file))
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const at = server.address()
  if (at === null || !(at instanceof Object)) throw new Error('No port')
  return { base: `http://localhost:${at.port}`, stop: () => server.close() }
}

async function look(page: Page, base: string, view: View) {
  await page.goto(base + view.path)
  await page.waitForTimeout(REST_MS)
  if (view.waits) {
    // A build without it is shown as it is.
    await page
      .getByText(view.waits)
      .first()
      .waitFor({ timeout: WAIT_MS })
      .catch(() => undefined)
  }
  try {
    await view.act?.(page)
    if (view.shows) {
      await page.locator(view.shows).first().waitFor({ timeout: WAIT_MS })
    }
  } catch {
    return undefined
  }
  if (view.act) await page.waitForTimeout(REST_MS / 2)
  return page.screenshot({ animations: 'disabled' })
}

async function inTheme(browser: Browser, base: string, theme: Theme) {
  const context = await browser.newContext({
    colorScheme: theme,
    deviceScaleFactor: 2,
    viewport: SIZES.desk,
  })
  context.setDefaultTimeout(WAIT_MS)
  const page = await context.newPage()
  await page.goto(`${base}/login`)
  await page.getByRole('button', { name: 'Sign in' }).first().click()
  await page.waitForTimeout(REST_MS)
  const shots = new Map<string, Buffer>()
  for (const view of VIEWS) {
    await page.setViewportSize(SIZES[view.size ?? 'desk'])
    const shot = await look(page, base, view)
    if (shot) shots.set(view.name, shot)
  }
  await context.close()
  return shots
}

/** CI machines come with Chrome; elsewhere CHROME names the program. */
export const openBrowser = () =>
  chromium.launch(
    process.env.CHROME
      ? { executablePath: process.env.CHROME }
      : { channel: 'chrome' },
  )

/** Every view of one build, by theme and then by the view's name. */
export async function shoot(dist: string) {
  const { base, stop } = await serve(dist)
  const browser = await openBrowser()
  try {
    const [light, dark] = await Promise.all([
      inTheme(browser, base, 'light'),
      inTheme(browser, base, 'dark'),
    ])
    return { light, dark }
  } finally {
    await browser.close()
    stop()
  }
}
