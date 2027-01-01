// What people do most, done with a pointer and a keyboard. Each task starts
// at an address and ends with something on screen that proves it worked.
import type { Locator, Page } from 'playwright-core'
import { done, reload, settled } from './settled.ts'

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

/** How far under the head of its log line `n` stands on screen. */
const placeIn = (view: Locator, n: string) =>
  view.evaluate((element, line) => {
    const found = element.querySelector(`.ln[data-n="${line}"]`)
    if (!found) throw new Error(`Line ${line} is not drawn`)
    return (
      found.getBoundingClientRect().top - element.getBoundingClientRect().top
    )
  }, n)

/** Waits until the line the address names can be seen in its log. */
const lineInSight = (page: Page, line: number) =>
  page.waitForFunction((n) => {
    const at = document
      .querySelector(`.ln.at[data-n="${n}"]`)
      ?.getBoundingClientRect()
    const view = document
      .querySelector('.lines [data-slot="scroll-area-viewport"]')
      ?.getBoundingClientRect()
    return (
      at !== undefined &&
      view !== undefined &&
      at.top >= view.top &&
      at.bottom <= Math.min(view.bottom, window.innerHeight)
    )
  }, line)

/** Opens a page with nothing kept but that token, or none at all. */
async function openAs(page: Page, token: string | undefined, path: string) {
  await done(page)
  // Off the app: a page that is left writes down what it showed.
  await page.goto(new URL('/logo.svg', page.url()).href)
  await page.evaluate((next) => {
    sessionStorage.clear()
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith('oore_auth_')) continue
      if (!next) localStorage.removeItem(key)
      else if (key.startsWith('oore_auth_token_'))
        localStorage.setItem(key, next)
    }
  }, token)
  await page.goto(new URL(path, page.url()).href)
}

export const TASKS: Array<Task> = [
  {
    name: 'Find an event in the audit log and keep it in the address',
    path: '/settings/audit-log',
    act: async (page) => {
      await page.getByPlaceholder('Search the audit log').fill('release')
      await page.waitForURL('**q=release')
      await reload(page)
      await page.getByText('Payment gateway migration').first().waitFor()
      await page.getByPlaceholder('Search the audit log').fill('zzzz')
      await page.getByText('Nothing matches').waitFor()
    },
  },
  {
    name: 'Add an app from a folder and run its first build',
    path: '/apps?demoScenario=empty',
    act: async (page) => {
      await page.getByRole('button', { name: 'Add app' }).click()
      const sheet = page.getByRole('dialog')
      const add = sheet.getByRole('button', { name: 'Add', exact: true })
      await add.click()
      await sheet.getByText('Type the folder').waitFor()
      await sheet.getByLabel('Folder on this Mac').fill('my_app')
      await add.click()
      await sheet.getByRole('alert').waitFor()
      // Sent again after a refusal, it leaves without asking to discard.
      await sheet.getByLabel('Folder on this Mac').fill('/Users/you/my_app')
      await add.click()
      await page.waitForURL('**add=pipeline**')
      await sheet.getByRole('button', { name: 'Add and run build' }).click()
      await page.waitForURL('**/builds/build-**')
      // Two sheets one after the other leave a page that still takes a press.
      await sheet.waitFor({ state: 'detached' })
      await page.getByRole('tab', { name: 'Logs' }).click()
      await page.waitForURL('**tab=logs**')
    },
  },
  {
    name: 'Add an app whose workflow file is found',
    path: '/apps',
    act: async (page) => {
      await page.getByRole('button', { name: 'Add app' }).click()
      const sheet = page.getByRole('dialog')
      await sheet.getByLabel('Repository').click()
      await page.keyboard.type('field-kit')
      await page.getByRole('option', { name: 'mobile/field-kit' }).click()
      await sheet.getByRole('button', { name: 'Add', exact: true }).click()
      await page.getByText('added with the pipeline').first().waitFor()
      await sheet.waitFor({ state: 'detached' })
    },
  },
  {
    name: 'Change a pipeline and save it',
    path: '/apps/proj-demo-001/pipelines/pipe-demo-001?tab=settings',
    act: async (page) => {
      await page.getByLabel('Name', { exact: true }).fill('Android Store')
      await page.getByRole('button', { name: 'Save', exact: true }).click()
      await page.getByRole('heading', { name: 'Android Store' }).waitFor()
      await page.getByText('unsaved change').waitFor({ state: 'detached' })
    },
  },
  {
    name: 'Ask before app settings are left with something typed',
    path: '/apps/proj-demo-001?tab=settings',
    act: async (page) => {
      const branch = page.getByLabel('Default branch')
      await branch.fill('develop')
      await page.getByRole('tab', { name: 'Overview' }).click()
      await page.getByRole('button', { name: 'Stay' }).click()
      await branch.press('Enter')
      await page.getByText('settings saved').first().waitFor()
    },
  },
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
    name: 'Start two things from the command bar',
    path: '/',
    act: async (page) => {
      const start = async (words: string, sheet: string) => {
        await page.keyboard.press('ControlOrMeta+k')
        await page.locator('[role=dialog] input').first().waitFor()
        await page.keyboard.type(words, { delay: 20 })
        await page.getByRole('option').first().waitFor()
        await page.keyboard.press('Enter')
        await page.getByRole('dialog', { name: sheet }).waitFor()
        await page.keyboard.press('Escape')
        await page
          .getByRole('dialog', { name: sheet })
          .waitFor({ state: 'detached' })
      }
      await start('add secret', 'Add secret')
      await start('invite', 'Invite user')
      // The page is free again: a sheet that opened twice kept it shut.
      await page.locator('.page [inert], .topbar[inert]').waitFor({
        state: 'detached',
      })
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
    name: 'Delete a key that apps still use',
    path: '/settings/store-accounts',
    act: async (page) => {
      const pick = async (key: string, item: string, verb: string) => {
        await button(page, `Actions for ${key}`).click()
        await page.getByRole('menuitem', { name: item }).click()
        await page
          .getByRole('alertdialog')
          .getByRole('button', { name: verb, exact: true })
          .click()
      }
      await pick('oore-publisher@oore-demo', 'Delete', 'Remove from all')
      await page.getByText('is removed from 2 apps').first().waitFor()
      await pick('oore-publisher@oore-demo', 'Delete', 'Delete')
      await page
        .getByText('oore-publisher@oore-demo is deleted')
        .first()
        .waitFor()
    },
  },
  {
    name: "Take one app's profile out of its certificate",
    path: '/apps/proj-demo-003/credentials/sid-demo-coin-adhoc',
    act: async (page) => {
      await button(page, 'Edit').click()
      const sheet = page.getByRole('dialog')
      await sheet.getByRole('checkbox').nth(1).click()
      await sheet.getByRole('button', { name: 'Save', exact: true }).click()
      await sheet.waitFor({ state: 'detached' })
      await page.getByText('coin-adhoc saved').first().waitFor()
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
    name: 'Raise a release',
    path: '/releases/rel-demo-001',
    act: async (page) => {
      await button(page, 'Raise to 50%').click()
      const sheet = page.getByRole('dialog')
      await sheet
        .getByRole('button', { name: 'Raise to 50%', exact: true })
        .click()
      await page.getByRole('heading', { name: /with 50% of users/ }).waitFor()
    },
  },
  {
    name: 'Halt a release',
    path: '/releases/rel-demo-001',
    act: async (page) => {
      await button(page, 'Halt').click()
      await page
        .getByRole('alertdialog')
        .getByRole('button', { name: 'Halt', exact: true })
        .click()
      await page.getByRole('heading', { name: /halted at 20%/ }).waitFor()
    },
  },
  {
    name: 'Halt a release with a double click',
    path: '/releases/rel-demo-001',
    act: async (page) => {
      await button(page, 'Halt').dblclick()
      const asked = page.getByRole('alertdialog')
      await asked.getByRole('button', { name: 'Halt', exact: true }).click()
      await page.getByRole('heading', { name: /halted at 20%/ }).waitFor()
      await asked.waitFor({ state: 'detached' })
    },
  },
  {
    name: 'Sign out and in again in another tab, and keep what was typed',
    path: '/apps/proj-demo-001?tab=settings',
    act: async (page) => {
      const branch = page.getByLabel('Default branch')
      await branch.fill('develop')
      const other = await page.context().newPage()
      // The same sign-in, written by hand: the demo has one person at a time.
      await other.goto(new URL('/logo.svg', page.url()).href)
      const kept = await other.evaluate(() => {
        const all = Object.entries(localStorage).filter(([key]) =>
          key.startsWith('oore_auth_'),
        )
        for (const [key] of all) localStorage.removeItem(key)
        return all
      })
      await page.getByRole('alert').getByText('Signed out').waitFor()
      await other.evaluate((all) => {
        for (const [key, value] of all) localStorage.setItem(key, value)
      }, kept)
      await page.getByText('Signed out').waitFor({ state: 'detached' })
      await other.close()
      await branch.press('Enter')
      await page.getByText('settings saved').first().waitFor()
    },
  },
  {
    name: 'Open a settings page after being made an owner',
    path: '/settings/users',
    act: async (page) => {
      // The role this browser kept when the person signed in.
      await page.evaluate(() => {
        for (const [key, value] of Object.entries(localStorage)) {
          if (!key.startsWith('oore_auth_user_')) continue
          const role = 'qa_viewer'
          localStorage.setItem(
            key,
            JSON.stringify({ ...JSON.parse(value), role }),
          )
        }
      })
      await reload(page)
      await page.locator('.page').getByText('Jamie Park').first().waitFor()
    },
  },
  {
    name: 'Sign in, and ask for the builds once',
    path: '/apps',
    act: async (page) => {
      await openAs(page, undefined, '/login')
      await done(page)
      const asked = await page.evaluateHandle(() => {
        const paths: Array<string> = []
        const send = window.fetch
        window.fetch = (...request) => {
          paths.push(new URL(new Request(...request).url).pathname)
          return send(...request)
        }
        return paths
      })
      await page.getByRole('button', { name: 'Sign in' }).first().click()
      await page.waitForURL((url) => url.pathname !== '/login')
      await settled(page)
      const paths = await asked.jsonValue()
      const builds = paths.filter((path) => path === '/v1/builds').length
      if (builds !== 1) throw new Error(`Builds were asked for ${builds} times`)
    },
  },
  {
    name: 'Open Oore after the session ended on the server',
    path: '/apps',
    act: async (page) => {
      await openAs(page, 'ended', '/apps')
      const ended = page.getByRole('alert')
      await ended.getByText('Signed out').waitFor()
      await ended.getByRole('link', { name: 'Sign in' }).click()
      await page.waitForURL('**/login*')
    },
  },
  {
    name: 'Resume a release of an app with a very long name',
    path: '/apps',
    act: async (page) => {
      await page.evaluate(() => {
        const send = window.fetch
        window.fetch = async (...asked) => {
          const answer = await send(...asked)
          const said = await answer.clone().text()
          const now = said.replaceAll(
            '"project_name":"FlutterShop"',
            `"project_name":"FlutterShop_${'international_'.repeat(5)}"`,
          )
          return now === said ? answer : new Response(now, answer)
        }
      })
      await page.locator('a[href="/releases"]:visible').first().click()
      const tile = page.locator('.stage-row', { hasText: 'Open testing' })
      const resume = tile.getByRole('button', { name: 'Resume' })
      await resume.waitFor()
      const [inner, outer] = [
        await resume.boundingBox(),
        await tile.boundingBox(),
      ]
      if (!inner || !outer || inner.x + inner.width > outer.x + outer.width)
        throw new Error('Resume is outside its tile')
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
    path: '/account/notifications',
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
      await page.getByRole('heading', { name: 'Errors' }).waitFor()
      await page.goBack()
    },
  },
  {
    name: 'Pin an app and a page, and let go of them in the sidebar',
    path: '/apps/proj-demo-001/pipelines/pipe-demo-001',
    act: async (page) => {
      const pin = page.getByRole('button', { name: 'Pin to sidebar' })
      await pin.click()
      const side = page.locator('.side')
      // Phones have no sidebar, so the lists are not there to look at.
      if (!(await side.isVisible())) return
      const pinned = side.getByRole('navigation', { name: 'Pinned' })
      await pinned.getByRole('link').first().waitFor()
      const apps = side.getByRole('navigation', { name: 'Apps' })
      const row = apps.locator('.keeps').nth(2)
      await row.hover()
      await row.getByRole('button', { name: /^Pin / }).click()
      await pinned.getByRole('link').nth(1).waitFor()
      const own = pinned.locator('.keeps', { has: page.getByRole('link') })
      for (const left of [1, 0]) {
        await own.nth(left).hover()
        await own
          .nth(left)
          .getByRole('button', { name: /^Unpin / })
          .click()
      }
      await pinned.waitFor({ state: 'detached' })
    },
  },
  {
    name: 'Choose what the sidebar lists, in the sidebar',
    path: '/',
    act: async (page) => {
      const side = page.locator('.side')
      if (!(await side.isVisible())) return
      const places = side.getByRole('navigation', { name: 'Main' })
      await side.getByRole('link', { name: 'All apps' }).waitFor()
      if ((await places.locator('[href="/apps"]').count()) > 0)
        throw new Error('Apps is in the sidebar twice')
      await side.getByRole('button', { name: 'Customize sidebar' }).click()
      await page.getByRole('menuitemcheckbox', { name: 'Apps' }).click()
      await places.locator('[href="/apps"]').waitFor()
    },
  },
  {
    name: 'Pick what the health graph shows',
    path: '/apps/proj-demo-001?tab=health',
    act: async (page) => {
      const pressed = (name: RegExp) =>
        page.getByRole('button', { name, pressed: true }).waitFor()
      await page.getByRole('button', { name: 'iPhone', exact: true }).click()
      await page.waitForURL('**platform=app_store**')
      await pressed(/^iPhone$/)
      // The older versions away.
      await page.getByRole('button', { name: 'Others', exact: true }).click()
      await page.locator('.graph .names:not(:has-text("Others"))').waitFor({
        state: 'attached',
      })
      await page.getByRole('button', { name: 'Launch' }).click()
      await page.waitForURL('**show=launch_time**')
      await pressed(/^Launch/)
      await page.getByRole('button', { name: /^Crash-free/ }).click()
      await page.waitForURL('**show=crash_free**')
      // Google Play's own crashes are behind Crashlytics'.
      await page.getByRole('button', { name: 'All', exact: true }).click()
      await page
        .getByRole('button', { name: 'Google Play', exact: true })
        .click()
      await page.waitForURL('**source=stores**')
    },
  },
  {
    name: 'Pick the errors an app caught, and find them picked on its release',
    path: '/apps/proj-demo-001?tab=health',
    act: async (page) => {
      const kind = (name: RegExp, pressed: boolean) =>
        page.getByRole('button', { name, pressed })
      await kind(/^Non-fatals \d+$/, false).click()
      await kind(/^Crashes \d+$/, true).click()
      await kind(/^ANRs \d+$/, true).click()
      await kind(/^Crashes \d+$/, false).waitFor()
      await page.getByText('Non-fatal: PaymentDeclined').first().waitFor()
      // Leaving while the tab still fetches code makes Firefox report the
      // files it gave up on as failed.
      await done(page)
      await page.goto(new URL('/releases/rel-demo-001', page.url()).href)
      await kind(/^Non-fatals \d+$/, true).waitFor()
      await kind(/^Crashes \d+$/, false).waitFor()
    },
  },
  {
    name: 'Go from the app over a limit to its health',
    path: '/health?tab=crashes',
    act: async (page) => {
      await page.locator('.tbl a.t').first().click()
      await page.waitForURL('**/apps/proj-demo-002?tab=health')
      await page.getByText('over 1.09%').first().waitFor()
    },
  },
  {
    name: "Read a day's builds with the keyboard and open them",
    path: '/health',
    act: async (page) => {
      await page.locator('.chart a').focus()
      await page.keyboard.press('ArrowLeft')
      await page
        .locator('.chart .said', { hasText: /\d+ builds?/ })
        .first()
        .waitFor()
      await page.keyboard.press('Enter')
      await page.waitForURL('**/builds?from=*')
    },
  },
  {
    name: 'Open a page at its top, and go back to where the last one was',
    path: '/builds',
    act: async (page) => {
      await scrollTo(page, 240)
      // A click would first scroll its link into view.
      await page
        .locator('.tbl a.t[href$="/build-demo-008"]')
        .evaluate((link: HTMLElement) => link.click())
      await page.waitForURL('**/builds/build-**')
      await page.getByRole('tab').first().waitFor()
      await standsAt(page, 0)
      await scrollTo(page, 60)
      await page.goBack()
      await page.waitForURL('**/builds')
      await standsAt(page, 240)
      await reload(page)
      await standsAt(page, 240)
      await page.goForward()
      await page.waitForURL('**/builds/build-**')
      await standsAt(page, 60)
      // The tabs may be below the fold, and a click would scroll to them.
      await page
        .getByRole('tab')
        .nth(1)
        .evaluate((tab: HTMLElement) => tab.click())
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
    name: 'Open the bell, clear one notice and then all, with the keyboard',
    path: '/',
    act: async (page) => {
      const bell = page.getByRole('button', { name: /^Notifications/ })
      const dot = page.locator('.bell .spot')
      const rows = page.locator('.needs .todo')
      const clear = (name: string) =>
        page.getByRole('button', { name, exact: true })
      await dot.waitFor()
      await bell.focus()
      await page.keyboard.press('Enter')
      await rows.first().waitFor()
      await dot.waitFor({ state: 'detached' })
      const before = await rows.count()
      const first = await rows.first().locator('a').textContent()
      await clear('Clear').first().focus()
      await page.keyboard.press('Enter')
      await rows.nth(before - 1).waitFor({ state: 'detached' })
      // The next row's button has the focus, not the top of the page.
      await page.waitForFunction(
        () => document.activeElement?.closest('.todo') !== null,
      )
      // What was seen and cleared stays so after a reload.
      await reload(page)
      await bell.click()
      await rows.first().waitFor()
      if ((await rows.first().locator('a').textContent()) === first) {
        throw new Error('A cleared notice came back')
      }
      if (await dot.count()) throw new Error('The dot came back')
      await clear('Clear all').click()
      await page.getByText('No new notifications').waitFor()
      // The trouble itself stays on Home.
      await page.getByRole('heading', { name: 'Needs attention' }).waitFor()
    },
  },
  {
    name: 'Ask why a build failed, with the keyboard',
    path: '/builds/build-demo-007',
    act: async (page) => {
      const ask = button(page, 'Explain with AI')
      await ask.focus()
      await page.keyboard.press('Enter')
      await ask.waitFor({ state: 'detached' })
      // The button is gone; the next one has the focus, not the whole page.
      await page.waitForFunction(
        () => document.activeElement?.closest('.page') !== null,
      )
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
      await reload(page)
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
  {
    name: 'Search a table, sort it, open a row and find it as it was',
    path: '/apps',
    act: async (page) => {
      const box = page.getByRole('searchbox', { name: 'Search apps' })
      await box.fill('acme')
      await page.waitForURL('**q=acme**')
      await page.getByRole('button', { name: 'App', exact: true }).click()
      await page.waitForURL('**sort=app**')
      const first = await page.locator('.tbl a.t').first().innerText()
      await page.locator('.tbl a.t').first().click()
      await page.waitForURL('**/apps/**')
      await page.goBack()
      await page.waitForURL('**q=acme**')
      if ((await box.inputValue()) !== 'acme') throw new Error('Words are lost')
      const again = await page.locator('.tbl a.t').first().innerText()
      if (again !== first) throw new Error('The order is lost')
    },
  },
  {
    name: 'Pick one of many apps by typing',
    path: '/builds',
    act: async (page) => {
      await page.getByRole('button', { name: 'Filters' }).click()
      const box = page.getByRole('combobox', { name: 'App', exact: true })
      await box.fill('native')
      await page.getByRole('option', { name: 'NativePayments' }).waitFor()
      await page.keyboard.press('Enter')
      await page.getByRole('button', { name: 'Show', exact: true }).click()
      await page.waitForURL('**app=**')
    },
  },
  {
    name: 'Keep what was typed when a sheet is closed by accident',
    path: '/testers',
    act: async (page) => {
      await button(page, 'New group').click()
      const sheet = page.getByRole('dialog', { name: 'New group' })
      const name = sheet.getByRole('textbox', { name: 'Name' })
      // The cursor starts in the first field, and a refusal goes to its own.
      await page.waitForFunction(
        () => document.activeElement?.tagName === 'INPUT',
      )
      await sheet.getByRole('button', { name: 'Save' }).click()
      await sheet.getByText('Name the group').waitFor()
      await name.fill('Beta crew')
      await page.keyboard.press('Escape')
      const ask = page.getByRole('alertdialog')
      await ask.getByRole('button', { name: 'Keep editing' }).click()
      await ask.waitFor({ state: 'detached' })
      if ((await name.inputValue()) !== 'Beta crew') throw new Error('Lost')
      await page.keyboard.press('Escape')
      await ask.getByRole('button', { name: 'Discard' }).click()
      await sheet.waitFor({ state: 'detached' })
      // The keyboard goes on from the button that opened it.
      await page.waitForFunction(
        () => document.activeElement?.textContent.trim() === 'New group',
      )
    },
  },
  {
    name: 'Go back from a page with something typed in a sheet',
    path: '/settings/sources',
    act: async (page) => {
      const more = page.getByRole('button', { name: 'More', exact: true })
      // A phone has its places at the foot, and the rest of them in a menu.
      if (await more.isVisible()) {
        await more.click()
        await page
          .getByRole('menuitem', { name: 'Notifications', exact: true })
          .click()
      } else {
        const main = page.getByRole('navigation', { name: 'Settings' })
        await main.getByRole('link', { name: 'Notifications' }).click()
      }
      await button(page, 'Add channel').click()
      const sheet = page.getByRole('dialog', { name: 'Add channel' })
      const name = sheet.getByRole('textbox', { name: 'Name' })
      await page.waitForFunction(
        () => document.activeElement?.closest('[role="dialog"]') !== null,
      )
      await name.fill('Beta crew')
      await sheet.getByRole('button', { name: 'Save' }).click()
      // A refusal takes the cursor to its field.
      await page.waitForFunction(() => {
        const row = document.activeElement?.closest('.row')
        return row?.querySelector('.err') != null
      })
      await page.goBack()
      const ask = page.getByRole('alertdialog')
      await ask.getByRole('button', { name: 'Keep editing' }).click()
      await ask.waitFor({ state: 'detached' })
      if ((await name.inputValue()) !== 'Beta crew') throw new Error('Lost')
    },
  },
  {
    name: 'Find the line where a build failed, and what else is in the log',
    path: '/builds/build-demo-history-4-03',
    act: async (page) => {
      await button(page, 'Open log').click()
      await page.waitForURL('**line=9086')
      await lineInSight(page, 9086)
      const find = page.getByRole('searchbox', { name: 'Find in log' })
      await page.keyboard.press('ControlOrMeta+f')
      await page.keyboard.type('variable')
      await page.getByText('1 of 1', { exact: true }).waitFor()
      await lineInSight(page, 3108)
      await find.press('Escape')
      await button(page, 'Next').click()
      await page.getByText('Error 1 of 3', { exact: true }).waitFor()
      // Pressed again, it goes back to the line it names.
      await button(page, 'Open log').click()
      await lineInSight(page, 9086)
      await reload(page)
      await lineInSight(page, 9086)
    },
  },
  {
    name: 'Stay at a match in a log while it is written',
    path: '/builds/build-demo-031?tab=logs',
    act: async (page) => {
      await page.locator('.ln').first().waitFor()
      await page.getByRole('searchbox', { name: 'Find in log' }).fill('gradle')
      await page.getByText(/^1 of \d+$/).waitFor()
      const lines = page.getByText(/^\d+ lines$/)
      const before = (await lines.textContent()) ?? ''
      await page.waitForFunction(
        (was) => document.querySelector('.log-head .m')?.textContent !== was,
        before,
      )
      await page.getByText(/^1 of \d+$/).waitFor({ timeout: 1000 })
    },
  },
  {
    name: 'Read back in a log while it is written',
    path: '/builds/build-demo-031?tab=logs',
    act: async (page) => {
      const view = page.locator('.lines [data-slot="scroll-area-viewport"]')
      const lines = () =>
        view.evaluate((element) => element.scrollHeight - element.clientHeight)
      await page.waitForFunction(() => {
        const at = document.querySelector(
          '.lines [data-slot="scroll-area-viewport"]',
        )
        return (
          at !== null &&
          at.scrollTop > 0 &&
          at.scrollHeight - at.clientHeight - at.scrollTop < 4
        )
      })
      await view.hover()
      await page.mouse.wheel(0, -900)
      await button(page, 'Latest').waitFor()
      // Safari and Firefox glide there.
      await view.evaluate(async (element) => {
        for (let still = 0, was = -1; still < 12; still += 1) {
          if (element.scrollTop !== was) still = 0
          was = element.scrollTop
          await new Promise(requestAnimationFrame)
        }
      })
      const before = await lines()
      const read = await view.evaluate((element) => {
        const { top } = element.getBoundingClientRect()
        const line = [...element.querySelectorAll<HTMLElement>('.ln')].find(
          (each) => each.getBoundingClientRect().top >= top,
        )
        return line?.dataset.n ?? ''
      })
      const at = await placeIn(view, read)
      await page.waitForFunction((was) => {
        const at = document.querySelector(
          '.lines [data-slot="scroll-area-viewport"]',
        )
        return at !== null && at.scrollHeight - at.clientHeight > was
      }, before)
      const now = await placeIn(view, read)
      if (Math.abs(now - at) > 1) {
        throw new Error(`A new line moved line ${read} by ${now - at} pixels`)
      }
      await button(page, 'Latest').click()
      await button(page, 'Latest').waitFor({ state: 'hidden' })
    },
  },
  {
    name: 'Open the log before it is here, and land on the line that failed',
    path: '/builds/build-demo-history-4-03',
    act: async (page) => {
      await reload(page)
      // At once, from inside the page: the button is there before the log.
      await page.waitForFunction(() => {
        const open = [...document.querySelectorAll('button')].find(
          (each) => each.textContent === 'Open log',
        )
        open?.click()
        return open !== undefined
      })
      await page.waitForURL('**line=9086')
      await lineInSight(page, 9086)
    },
  },
  {
    name: 'Leave a page while its code is still on its way',
    path: '/apps',
    act: async (page) => {
      // Safari and Firefox say that what a page still fetches has failed as
      // soon as it is left. That must not bring the old page back.
      await done(page)
      await page.evaluate(() => {
        sessionStorage.removeItem('oore_load_failure_reload_at')
        addEventListener('beforeunload', () =>
          dispatchEvent(new Event('vite:preloadError')),
        )
        location.href = '/releases'
      })
      await page.waitForURL('**/releases')
      await page.getByRole('heading', { name: 'Releases' }).first().waitFor()
      const reloaded = await page.evaluate(() =>
        sessionStorage.getItem('oore_load_failure_reload_at'),
      )
      if (reloaded) throw new Error('The page that was left came back')
    },
  },
  {
    name: 'Find one of 300 apps in the list',
    path: '/apps?demoScenario=portfolio',
    act: async (page) => {
      await page.getByText('1–50 of 300').waitFor()
      await button(page, 'Show more').click()
      await page.getByText('1–100 of 300').waitFor()
      await page.getByLabel('Search apps').fill('cedar returns')
      await page.getByText('of 300').waitFor({ state: 'detached' })
      await page.getByRole('link', { name: 'Cedar Returns' }).click()
      await page.waitForURL('**/apps/*')
    },
  },
]
