// What people do most, done with a pointer and a keyboard. Each task starts
// at an address and ends with something on screen that proves it worked.
import type { Page } from 'playwright-core'

export interface Task {
  name: string
  path: string
  act: (page: Page) => Promise<void>
}

const button = (page: Page, name: string) =>
  page.locator('.page').getByRole('button', { name, exact: true }).first()

/** How far the page is scrolled, or `undefined` while there is none. */
const scrolled = (page: Page) =>
  page.evaluate(() => document.querySelector('.stage')?.scrollTop)

/** Waits until the page stands at `top`, give or take a pixel. */
const standsAt = (page: Page, top: number) =>
  page.waitForFunction((want) => {
    const stage = document.querySelector('.stage')
    return stage !== null && Math.abs(stage.scrollTop - want) <= 1
  }, top)

/** Scrolls the page to `top`, as soon as it is that tall, and lets go. */
const scrollTo = async (page: Page, top: number) => {
  await page.waitForFunction((want) => {
    const stage = document.querySelector('.stage')
    stage?.scrollTo(0, want)
    return stage?.scrollTop === want
  }, top)
  await page.waitForTimeout(100)
}

export const TASKS: Array<Task> = [
  {
    name: 'Find an app in the command bar',
    path: '/',
    act: async (page) => {
      await page.keyboard.press('ControlOrMeta+k')
      await page.locator('[role=dialog] input').first().waitFor()
      await page.keyboard.type('internaladmin', { delay: 20 })
      await page.getByRole('option').first().waitFor()
      await page.keyboard.press('Enter')
      await page.waitForURL('**/apps/proj-demo-002**')
    },
  },
  {
    name: 'Run a build',
    path: '/apps/proj-demo-001/pipelines/pipe-demo-001',
    act: async (page) => {
      await button(page, 'Run build').click()
      const sheet = page.getByRole('dialog')
      await sheet.waitFor()
      await sheet
        .getByRole('button', { name: 'Run build', exact: true })
        .click()
      await page.waitForURL('**/builds/**')
    },
  },
  {
    name: 'Give a person an app',
    path: '/apps/proj-demo-002?tab=settings',
    act: async (page) => {
      await button(page, 'Add person').click()
      const sheet = page.getByRole('dialog')
      await sheet.getByRole('checkbox').first().click()
      await sheet.getByRole('button', { name: 'Add', exact: true }).click()
      await sheet.waitFor({ state: 'detached' })
    },
  },
  {
    name: 'Choose from a menu with the keyboard',
    path: '/settings/users',
    act: async (page) => {
      const menu = page.locator('.tbl .btn[aria-haspopup]').first()
      await menu.focus()
      await page.keyboard.press('Enter')
      await page.getByRole('menuitem').first().waitFor()
      await page.keyboard.press('Escape')
      await page.getByRole('menuitem').first().waitFor({ state: 'detached' })
    },
  },
  {
    name: 'Turn a rule on',
    path: '/account',
    act: async (page) => {
      const toggle = page.getByRole('switch').first()
      const was = await toggle.getAttribute('aria-checked')
      await toggle.click()
      await page
        .locator(`[role=switch][aria-checked="${was !== 'true'}"]`)
        .first()
        .waitFor()
    },
  },
  {
    name: 'Move between tabs and back',
    path: '/apps/proj-demo-001',
    act: async (page) => {
      await page.getByRole('tab', { name: 'Health' }).click()
      await page.waitForURL('**tab=health**')
      await page.getByText('Crashes and ANRs').first().waitFor()
      await page.goBack()
    },
  },
  {
    name: 'Open a page at its top, and go back to where the last one was',
    path: '/builds',
    act: async (page) => {
      await scrollTo(page, 240)
      // A click would first scroll its link into view.
      await page
        .locator('.tbl a.t')
        .nth(2)
        .evaluate((link: HTMLElement) => link.click())
      await page.waitForURL('**/builds/build-**')
      await page.getByRole('tab').first().waitFor()
      await standsAt(page, 0)
      await scrollTo(page, 60)
      await page.goBack()
      await page.waitForURL('**/builds')
      await standsAt(page, 240)
      await page.reload()
      await standsAt(page, 240)
      await page.goForward()
      await page.waitForURL('**/builds/build-**')
      await standsAt(page, 60)
      await page.getByRole('tab').nth(1).click()
      await page.waitForURL('**tab=**')
      if ((await scrolled(page)) !== 60) throw new Error('A tab moved the page')
    },
  },
  {
    name: 'Skip the sidebar, and start each page at its heading',
    path: '/apps',
    act: async (page) => {
      const heading = (name: string) =>
        page.waitForFunction(
          (wanted) =>
            document.activeElement?.matches('.stage h1') === true &&
            document.activeElement.textContent === wanted,
          name,
        )
      const skip = page.getByRole('link', { name: 'Skip to page' })
      await skip.focus()
      await page.keyboard.press('Enter')
      await heading('Apps')
      await page.locator('a[href="/builds"]').first().click()
      await page.waitForURL('**/builds')
      await heading('Builds')
    },
  },
  {
    name: 'Shut the sidebar to its icons and open it',
    path: '/apps',
    act: async (page) => {
      const wide = page.viewportSize()
      // A phone has its places at the foot.
      if (!wide || wide.width < 800) return
      const width = (selector: string) =>
        page
          .locator(selector)
          .evaluate((element) => element.getBoundingClientRect().width)
      const fills = async (window: number) => {
        const both = (await width('.side')) + (await width('.main'))
        if (Math.abs(both - window) > 24) {
          throw new Error(`${both} of ${window} pixels are used`)
        }
      }
      await page.getByRole('button', { name: 'Shut sidebar' }).click()
      await page.locator('.app.shut').waitFor()
      await fills(wide.width)
      await page.reload()
      await page.locator('.app.shut .side').waitFor()
      const main = page.getByRole('navigation', { name: 'Main' })
      await main.getByRole('link', { name: 'Builds' }).click()
      await page.waitForURL('**/builds')
      await page.getByRole('button', { name: 'Open sidebar' }).click()
      await page.locator('.app:not(.shut)').waitFor()
      await fills(wide.width)
      // A small window starts with icons and keeps its own choice.
      await page.setViewportSize({ width: 900, height: wide.height })
      await page.locator('.app.shut').waitFor()
      await fills(900)
      await page.getByRole('button', { name: 'Open sidebar' }).click()
      await page.locator('.app:not(.shut)').waitFor()
      await fills(900)
      await page.getByRole('button', { name: 'Shut sidebar' }).click()
      await page.setViewportSize(wide)
      await page.locator('.app:not(.shut)').waitFor()
    },
  },
]
