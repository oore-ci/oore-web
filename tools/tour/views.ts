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
    name: 'Inbox',
    note: 'What needs you, what is under way and what is done, with the first one open',
    path: '/',
    waits: 'signing expires',
  },
  {
    name: 'Build that failed',
    note: 'The step, the tests and the line of the log that say why, facts on the right',
    path: '/builds/build-demo-007',
  },
  {
    name: 'Build that is running',
    note: 'Time left, and each step against what it usually takes',
    path: '/builds/build-demo-001',
  },
  {
    name: 'Build that passed',
    note: 'Steps, log, files and where it was released',
    path: '/builds/build-demo-004',
  },
  {
    name: 'Builds, filter',
    note: 'Words, app, branch, person, source and time, kept in the address',
    path: '/builds',
    act: click('Filter'),
    shows: '[role=dialog]',
  },
  {
    name: 'Releases',
    note: 'Every rollout and review across apps, what is stopped first',
    path: '/releases',
    shows: '.item',
  },
  {
    name: 'Approvals',
    note: 'What an agent asks for, and exactly what it would send',
    path: '/approvals',
  },
  {
    name: 'Apps',
    note: 'The last 30 builds of each app as marks that open them',
    path: '/apps',
  },
  {
    name: 'App',
    note: 'What is stuck, each pipeline with its runs, and what is in the stores',
    path: FLUTTER_SHOP,
  },
  { name: 'Insights', note: 'Which pipelines fail', path: '/insights' },
  {
    name: 'Runners',
    note: 'Settings keep their own list beside them',
    path: '/settings/runners',
  },
  {
    name: 'Audit log',
    note: 'One line for each thing somebody did',
    path: '/settings/audit-log',
  },
  {
    name: 'Command bar',
    note: 'Ctrl or Cmd K finds apps, builds and releases, and runs actions',
    path: '/',
    act: find('flutter'),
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
    name: 'Account',
    note: 'Theme, accent, row height, times, sidebar and shortcuts',
    path: '/account',
  },
  {
    name: 'Office wall',
    note: 'The inbox for a screen across the room',
    path: '/wall',
    size: 'wall',
    shows: '.app.wall',
  },
  {
    name: 'Inbox on a phone',
    note: 'The list is the page; what you tap covers it',
    path: '/',
    size: 'phone',
  },
  {
    name: 'Failed build on a phone',
    note: 'The reason without scrolling',
    path: '/builds/build-demo-007',
    size: 'phone',
  },
  {
    name: 'App on a phone',
    note: 'The facts in a few lines, then what needs you',
    path: FLUTTER_SHOP,
    size: 'phone',
  },
]
