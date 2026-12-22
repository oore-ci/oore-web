// What the before and after tour looks at. A view that the older build
// cannot show, because `shows` never appears there, counts as new.
import type { Page } from 'playwright-core'

export interface View {
  name: string
  /** One line: what to look for. */
  note: string
  path: string
  size?: 'desk' | 'phone' | 'wall'
  /** Text that lands late and has to be there first. */
  waits?: string
  /** What a person does once the page is there. */
  act?: (page: Page) => Promise<void>
  /** A selector that must be on screen for the view to count. */
  shows?: string
}

const press =
  (...keys: Array<string>) =>
  async (page: Page) => {
    for (const key of keys) await page.keyboard.press(key)
  }

const find = (words: string) => async (page: Page) => {
  await page.keyboard.press('ControlOrMeta+k')
  await page.locator('[role=dialog] input').first().waitFor()
  await page.keyboard.type(words, { delay: 20 })
}

const click = (name: string) => async (page: Page) => {
  await page.getByRole('button', { name, exact: true }).first().click()
}

const FLUTTER_SHOP = '/apps/proj-demo-001'

export const VIEWS: Array<View> = [
  {
    name: 'Home',
    note: 'The day as a strip, what needs you, time left, rollouts with their percent',
    path: '/',
    waits: 'signing expires',
  },
  {
    name: 'Command bar',
    note: 'Ctrl or Cmd K finds apps, builds and releases, and runs actions',
    path: '/',
    act: find('flutter'),
    shows: '[role=dialog]',
  },
  {
    name: 'Command bar, actions',
    note: 'Run a build, change the theme or open a page without the mouse',
    path: '/',
    act: find('run'),
    shows: '[role=dialog]',
  },
  {
    name: 'Keyboard shortcuts',
    note: 'Press ? anywhere; every key can be turned off in Account',
    path: '/',
    act: press('?'),
    shows: '[role=dialog]',
  },
  {
    name: 'Releases',
    note: 'Every rollout and review across apps on one page',
    path: '/releases',
    shows: '.main .row',
  },
  {
    name: 'Build that failed',
    note: 'Leads with the reason and the lines of the log that say it',
    path: '/builds/build-demo-007',
  },
  {
    name: 'Build that is running',
    note: 'Time left, from what this pipeline usually takes',
    path: '/builds/build-demo-001',
  },
  {
    name: 'Build that passed',
    note: 'Files first, then where it was released',
    path: '/builds/build-demo-004',
  },
  {
    name: 'Builds',
    note: 'Grouped by day, with what each failure was',
    path: '/builds',
  },
  {
    name: 'Builds, filter',
    note: 'Words, app, branch, person, source and time, kept in the address',
    path: '/builds',
    act: click('Filter'),
    shows: '[role=dialog]',
  },
  {
    name: 'Apps',
    note: 'The last builds of each app as marks that open them',
    path: '/apps',
  },
  {
    name: 'App',
    note: 'Each pipeline with its recent builds',
    path: FLUTTER_SHOP,
  },
  { name: 'Insights', note: 'Builds per day', path: '/insights' },
  {
    name: 'Account',
    note: 'Theme, row height, times, shortcuts and notifications',
    path: '/account',
  },
  {
    name: 'Office wall',
    note: 'Home for a screen across the room',
    path: '/wall',
    size: 'wall',
    shows: '.app.wall',
  },
  { name: 'Home on a phone', note: 'The same order', path: '/', size: 'phone' },
  {
    name: 'Failed build on a phone',
    note: 'The reason without scrolling',
    path: '/builds/build-demo-007',
    size: 'phone',
  },
]
