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
