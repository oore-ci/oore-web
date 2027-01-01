// Takes one build of the demo through every view of the tour.
import { chromium, type Browser, type Page } from 'playwright-core'
import type { Theme } from './names.ts'
import { serve } from './serve.ts'
import { share, type View } from './views.ts'

const SIZES = {
  desk: { width: 1440, height: 900 },
  phone: { width: 390, height: 844 },
  small: { width: 320, height: 640 },
  wall: { width: 1920, height: 1080 },
}
/** Long enough for the demo to answer and the page to come to rest. */
const REST_MS = 1200
const WAIT_MS = 4000
/** Windows side by side in each theme, each in a browser of its own. */
const LANES = 2

/** Waits for what is still drawn as loading; what never loads is shown so. */
const loaded = (page: Page) =>
  page
    .waitForFunction(
      () => !document.querySelector('[aria-busy="true"]'),
      null,
      {
        timeout: WAIT_MS,
      },
    )
    .then(() => page.waitForTimeout(REST_MS / 4))
    .catch(() => undefined)

async function look(page: Page, base: string, view: View) {
  await page.goto(base + view.path)
  await page.waitForTimeout(REST_MS)
  await loaded(page)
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
  if (view.act) {
    await page.waitForTimeout(REST_MS / 2)
    await loaded(page)
  }
  return page.screenshot({ animations: 'disabled' })
}

/** Which Oore the demo plays; the address of a view says so. */
const scenarioOf = (view: View) =>
  new URL(view.path, 'http://localhost').searchParams.get('demoScenario')

/** Signs in by first name, or as the owner, who is first. */
async function signIn(
  page: Page,
  base: string,
  as?: View['as'],
  scenario?: string | null,
) {
  await page.goto(`${base}/login${scenario ? `?demoScenario=${scenario}` : ''}`)
  const rows = as ? page.locator('.row', { hasText: as }) : page
  await rows.getByRole('button', { name: 'Sign in' }).first().click()
  await page.waitForTimeout(REST_MS)
}

/** Takes one window through `views`, and keeps each picture in `shots`. */
async function walk(
  browser: Browser,
  base: string,
  theme: Theme,
  views: Array<View>,
  shots: Map<string, Buffer>,
) {
  const context = await browser.newContext({
    colorScheme: theme,
    deviceScaleFactor: 2,
    viewport: SIZES.desk,
  })
  context.setDefaultTimeout(WAIT_MS)
  const page = await context.newPage()
  await signIn(page, base)
  let who: View['as']
  let scenario: string | null = null
  for (const view of views) {
    if (view.as !== who || scenarioOf(view) !== scenario) {
      // A page writes down its answers as it is left. A picture is no page,
      // so what is forgotten from there stays forgotten.
      await page.goto(`${base}/logo.svg`)
      await page.evaluate(() => {
        localStorage.clear()
        sessionStorage.clear()
      })
      who = view.as
      scenario = scenarioOf(view)
      await signIn(page, base, who, scenario)
    }
    await page.setViewportSize(SIZES[view.size ?? 'desk'])
    const shot = await look(page, base, view)
    if (shot) shots.set(view.name, shot)
  }
  await context.close()
}

/** CI machines come with Chrome; elsewhere CHROME names the program. */
export const openBrowser = () =>
  chromium.launch(
    process.env.CHROME
      ? { executablePath: process.env.CHROME }
      : { channel: 'chrome' },
  )

/** These views of one build, by theme and then by the view's name. */
export async function shoot(dist: string, views: Array<View>) {
  const { base, stop } = await serve(dist)
  const shots = {
    light: new Map<string, Buffer>(),
    dark: new Map<string, Buffer>(),
  }
  const lane = async (at: number) => {
    const mine = share(views, at + 1, LANES)
    const browser = await openBrowser()
    try {
      await Promise.all([
        walk(browser, base, 'light', mine, shots.light),
        walk(browser, base, 'dark', mine, shots.dark),
      ])
    } finally {
      await browser.close()
    }
  }
  try {
    await Promise.all(Array.from({ length: LANES }, (_, at) => lane(at)))
    return shots
  } finally {
    stop()
  }
}
