import type { Page, Request } from 'playwright-core'

const REST_MS = 500
/** As `AHEAD_MS` in `src/shell/frame.tsx`, and a little for its timer. */
const AHEAD_MS = 2000 + REST_MS
const FRAME = 'frame'

const fetching = new WeakMap<Page, Set<Request>>()

/** Notes from here on what the page fetches, and when its frame was drawn. */
export async function watch(page: Page) {
  const open = new Set<Request>()
  fetching.set(page, open)
  page.on('request', (request) => open.add(request))
  page.on('requestfinished', (request) => open.delete(request))
  page.on('requestfailed', (request) => open.delete(request))
  // What the page before still asked for ends with it.
  page.on('domcontentloaded', () => open.clear())
  await page.addInitScript((name) => {
    let drawn = false
    new MutationObserver(() => {
      const now = document.querySelector('.skip') !== null
      if (now && !drawn) performance.mark(name)
      drawn = now
    }).observe(document, { childList: true, subtree: true })
  }, FRAME)
}

/** Long enough for what was asked for to be on screen. */
export async function settled(page: Page) {
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(REST_MS)
}

/**
 * Waits until the page can be left. It fetches code ahead of time two seconds
 * after it is drawn. Leaving before that lands is an error to WebKit and
 * Firefox, and WebKit then refuses the same file to the page that follows
 * (https://bugs.webkit.org/show_bug.cgi?id=270357). It is ours, not the
 * page's.
 */
export async function done(page: Page) {
  await page.waitForFunction(
    ({ name, ahead }) => {
      const drawn = performance.getEntriesByName(name).at(-1)
      return !drawn || performance.now() - drawn.startTime > ahead
    },
    { name: FRAME, ahead: AHEAD_MS },
  )
  const open = fetching.get(page)
  for (let quiet = 0; quiet < 3; quiet += 1) {
    if (open?.size) quiet = 0
    await page.waitForTimeout(REST_MS / 5)
  }
}

/** Reloads the page once it can be left. */
export async function reload(page: Page) {
  await done(page)
  await page.reload()
}
