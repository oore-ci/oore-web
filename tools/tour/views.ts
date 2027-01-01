// What the before and after tour looks at. A view that the older build
// cannot show, because `shows` never appears there, counts as new.
import type { Page } from 'playwright-core'

export interface View {
  name: string
  /** One line: what to look for. */
  note: string
  path: string
  size?: 'desk' | 'phone' | 'small' | 'wall'
  /** Who looks, by first name. The owner, when nobody is named. */
  as?: 'Taylor' | 'Morgan'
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

/** Brings the words to the top of what is on screen. */
const downTo = (words: string) => async (page: Page) => {
  const found = page.locator('.page').getByText(words, { exact: true }).first()
  await found.evaluate((element) => element.scrollIntoView())
}

const FLUTTER_SHOP = '/apps/proj-demo-001'
const INTERNAL_ADMIN = '/apps/proj-demo-002'
const NATIVE_PAYMENTS = '/apps/proj-demo-003'
const IOS = `${FLUTTER_SHOP}/pipelines/pipe-demo-002`
const PAYMENTS_PIPELINE = `${NATIVE_PAYMENTS}/pipelines/pipe-demo-004`

export const VIEWS: Array<View> = [
  {
    name: 'Home',
    note: 'What needs someone, most harm first, then builds and releases',
    path: '/',
    waits: 'Needs attention',
  },
  {
    name: 'Notifications',
    note: 'All of them, each with a way to clear it, and no dot once open',
    path: '/',
    waits: 'Needs attention',
    act: async (page) => {
      await page.locator('.bell').click()
      await page.locator('.needs .todo').first().waitFor()
    },
  },
  {
    name: 'Build that failed',
    note: 'Why it failed first, then the tabs, with the details beside them',
    path: '/builds/build-demo-007',
  },
  {
    name: 'Where a build failed, in its log',
    note: 'The red line is on screen, among 9,000 others',
    path: '/builds/build-demo-history-4-03',
    act: async (page) => {
      await click('Open log')(page)
      await page.locator('.ln.at').waitFor()
    },
    shows: '.ln.at',
  },
  {
    name: 'Build that is running',
    note: 'The step it is at, how far it is and when it is ready',
    path: '/builds/build-demo-001',
  },
  {
    name: 'Log that is being written',
    note: 'The newest line stays in sight, and each step has its usual time',
    path: '/builds/build-demo-031?tab=logs',
  },
  {
    name: 'Build that passed',
    note: 'Steps, log, files and where it was released',
    path: '/builds/build-demo-004',
  },
  {
    name: 'Builds',
    note: 'A table to search, narrow and page through',
    path: '/builds',
  },
  {
    name: 'Builds, filter',
    note: 'App, branch, person, source and time, kept in the address',
    path: '/builds',
    act: click('Filters'),
    shows: '[role=dialog]',
  },
  {
    name: 'Builds, one of 300 apps',
    note: 'Typing narrows the apps, each with its icon',
    path: '/builds?demoScenario=portfolio',
    act: async (page) => {
      await click('Filters')(page)
      await page.getByRole('combobox', { name: 'App', exact: true }).fill('ti')
    },
    // What does not match stays in the list, hidden.
    shows: '[role=option]:visible',
  },
  {
    name: 'Releases',
    note: 'Every rollout and review across apps, what is stopped first',
    path: '/releases',
    shows: 'text=In progress',
  },
  {
    name: 'Releases, live only',
    note: 'One table for what moves and what is live, narrowed by a toggle',
    path: '/releases?show=live',
  },
  {
    name: 'Approvals',
    note: 'Every row that waits has its answer beside it',
    path: '/approvals',
  },
  {
    name: 'Apps',
    note: 'Each app with its last build, how often it passes and what is live',
    path: '/apps',
  },
  {
    name: 'App',
    note: 'What is stuck, each pipeline with its runs, and what is in the stores',
    path: FLUTTER_SHOP,
  },
  {
    name: 'App without a release',
    note: 'Its builds; each says where it can go',
    path: '/apps/proj-demo-004',
  },
  {
    name: 'Add a release step',
    note: 'Where it goes is all it asks',
    path: `${FLUTTER_SHOP}?tab=releases`,
    act: async (page) => {
      await page.getByRole('button', { name: 'Add step' }).click()
    },
    shows: '[role=dialog]',
  },
  {
    name: 'App, releases',
    note: 'What each store has, the path a release takes, and its next step',
    path: `${FLUTTER_SHOP}?tab=releases`,
    shows: 'button:has-text("Add step")',
  },
  {
    name: 'Raise a release',
    note: 'The crash rate against its limit, the next steps, and what follows',
    path: `${FLUTTER_SHOP}?tab=releases`,
    act: async (page) => {
      await page.getByRole('button', { name: 'Raise to 50%' }).first().click()
    },
    shows: '[role=dialog]',
  },
  {
    name: 'Release, who has it',
    note: 'Devices, share and crash-free rate of this build, and its new crashes',
    path: '/releases/rel-demo-001',
    waits: 'Adoption by version',
  },
  {
    name: 'Release without Firebase, who has it',
    note: 'Installed devices of this version, from Google Play reports',
    path: '/releases/rel-demo-009',
    waits: 'Installed on',
  },
  {
    name: 'Release on TestFlight',
    note: 'What testers did with the build',
    path: '/releases/rel-demo-007',
    waits: 'Installed by',
  },
  {
    name: 'Release on a phone, who has it',
    note: 'The same, stacked',
    path: '/releases/rel-demo-001',
    size: 'phone',
    waits: 'Adoption by version',
  },
  {
    name: 'Build in use',
    note: 'On how many phones the build is, beside it',
    path: '/builds/build-demo-004',
    waits: 'Adoption',
  },
  {
    name: 'Build, where it can go',
    note: 'Send to: testers, a link and each store, with what is missing',
    path: '/builds/build-demo-017',
  },
  {
    name: 'Build, sent to a store not connected yet',
    note: 'Asks for the key and says where it comes from, then sends',
    path: '/builds/build-pipe-solo-12?demoScenario=solo',
    act: async (page) => {
      // The rows are testers, a link, Google Play and the App Store.
      await page
        .getByRole('button', { name: 'Send', exact: true })
        .nth(1)
        .click()
    },
    shows: '.drawer',
  },
  {
    name: 'Add the first app, no code connected yet',
    note: 'Connecting the code is part of adding the app',
    path: '/apps?demoScenario=docker',
    act: async (page) => {
      await page.getByRole('button', { name: 'Add app' }).first().click()
    },
    shows: '[role=dialog]',
  },
  {
    name: 'Updates, Oore in Docker',
    note: 'A release is out, and the command that brings it',
    path: '/settings/updates?demoScenario=docker',
  },
  {
    name: 'Set up, who signs in',
    note: 'For one person, choosing it finishes setup',
    path: '/setup?demoScenario=setup',
    act: async (page) => {
      await page.getByLabel('Token').first().fill('demo')
      await click('Continue')(page)
      await page.getByText('Who signs in').waitFor()
    },
  },
  {
    name: 'Add a runner',
    note: 'A machine, then one short command under the other',
    path: '/settings/runners/new',
  },
  {
    name: 'Add a runner, copied',
    note: 'The clipboard turns into a tick where it was pressed',
    path: '/settings/runners/new',
    act: async (page) => {
      await page.getByRole('button', { name: /^Copy/ }).first().click()
    },
  },
  {
    name: 'Make a Google key',
    note: 'The command is a box to copy, and only the way out is a button',
    path: '/settings/store-accounts',
    act: async (page) => {
      await click('Add account')(page)
      await page.getByRole('combobox', { name: 'Store', exact: true }).click()
      await page.getByRole('option', { name: 'Google', exact: true }).click()
      await page.getByText('Create the key in Google Cloud Shell').waitFor()
    },
    shows: '[role=dialog] pre',
  },
  {
    name: 'Add a runner on a phone',
    note: 'The commands wrap',
    path: '/settings/runners/new',
    size: 'phone',
  },
  {
    name: 'App, the stores it goes to',
    note: 'Each row says whose account it uses and when it was read',
    path: `${FLUTTER_SHOP}?tab=releases`,
    waits: 'Google Play',
  },
  {
    name: 'App, a refused account',
    note: 'A short reason, and the button that fixes it',
    path: `${NATIVE_PAYMENTS}?tab=releases`,
    waits: 'Google Play',
  },
  {
    name: 'App, what the store said',
    note: 'The account to let in, and the whole answer of the store',
    path: `${NATIVE_PAYMENTS}?tab=releases`,
    waits: 'Google Play',
    act: async (page) => {
      await click('Google Play actions')(page)
      await page.getByRole('menuitem', { name: 'Details' }).click()
    },
  },
  {
    name: 'Change Google Play, reports bucket',
    note: 'Where Google keeps the installed devices of each version',
    path: `${FLUTTER_SHOP}?tab=releases`,
    act: async (page) => {
      await page.getByRole('button', { name: 'Google Play actions' }).click()
      await page.getByRole('menuitem', { name: 'Change' }).click()
      await page.getByText('Reports bucket').waitFor()
    },
  },
  {
    name: 'Disconnect Google Play',
    note: 'Who stops publishing is named, and nothing has to be done first',
    path: `${FLUTTER_SHOP}?tab=releases`,
    waits: 'Google Play',
    act: async (page) => {
      await click('Google Play actions')(page)
      await page.getByRole('menuitem', { name: 'Disconnect' }).click()
    },
  },
  {
    name: 'Connect Firebase',
    note: 'One service account, and the apps it sees in Firebase',
    path: `${INTERNAL_ADMIN}?tab=health`,
    waits: 'Firebase',
    act: async (page) => {
      await page.getByRole('button', { name: 'Connect' }).last().click()
      await page.getByText('Android app').first().waitFor()
    },
  },
  {
    name: "Connect Google Play with the organization's account",
    note: 'What every app can use is there to pick, beside a new file',
    path: `${INTERNAL_ADMIN}?tab=releases`,
    waits: 'Google Play',
    act: async (page) => {
      await page.getByRole('button', { name: 'Connect' }).nth(1).click()
      await page
        .getByRole('dialog')
        .getByText(/PLAY_SERVICE|oore-publisher/)
        .first()
        .click()
      await page.getByRole('option').first().waitFor()
    },
  },
  {
    name: 'App, settings on a phone',
    note: 'One page, a heading for each kind of setting',
    path: `${FLUTTER_SHOP}?tab=settings`,
    size: 'phone',
    shows: 'text=Signing files',
  },
  {
    name: 'Delete a key in use',
    note: 'It has to leave its apps first; the question names them and offers it',
    path: '/settings/store-accounts',
    act: async (page) => {
      await page
        .getByRole('button', {
          name: /^(Actions for oore-publisher@oore-demo|oore-publisher@oore-demo actions)$/,
        })
        .first()
        .click()
      await page.getByRole('menuitem', { name: 'Delete' }).click()
    },
    shows: 'text=Remove from all',
  },
  {
    name: 'Signing and secrets',
    note: 'Every key and secret in one table, shared or of one app',
    path: '/settings/secrets',
    waits: 'SENTRY_AUTH_TOKEN',
  },
  {
    name: 'Store accounts',
    note: 'Each account, what may use it and what does',
    path: '/settings/store-accounts',
    waits: 'Example team key',
  },
  {
    name: 'General',
    note: 'Edit and Test are in the row, not behind a menu',
    path: '/settings/general',
    waits: 'Sign-in',
  },
  {
    name: 'Runners',
    note: 'Builds are paused and resumed here',
    path: '/settings/runners',
    waits: 'mac-mini-m2',
  },
  {
    name: 'Freeze all releases',
    note: 'From the list of every release, for owners and admins',
    path: '/releases',
    act: click('Freeze all'),
    shows: '[role=dialog]',
  },
  {
    name: 'Storage',
    note: 'Sizes are in GB',
    path: '/settings/artifacts',
    waits: 'Cleanup',
  },
  {
    name: 'Pipeline',
    note: 'Its builds are the page, with room for every column',
    path: IOS,
    waits: 'Settings',
  },
  {
    name: 'Tests of a build',
    note: 'The tab also opens from its own address',
    path: '/builds/build-demo-007?tab=tests',
    shows: 'text=Failed tests',
  },
  {
    name: 'Signing and secrets on a phone',
    note: 'One line for each',
    path: '/settings/secrets',
    size: 'phone',
    shows: 'text=SENTRY_AUTH_TOKEN',
  },
  {
    name: 'Signing and secrets, App-specific',
    note: "Every app's own keys in one place, to find and change",
    path: '/settings/secrets?tab=apps',
    shows: 'text=coin-upload',
  },
  {
    name: 'One key',
    note: 'Every app and workflow file that uses it, and who changed it last',
    path: '/settings/store-accounts/secret-PLAY_SERVICE_ACCOUNT',
    shows: 'text=Used by',
  },
  {
    name: 'Edit a certificate',
    note: 'One profile can go, or be added, and the rest stay',
    path: '/apps/proj-demo-003/credentials/sid-demo-coin-adhoc',
    act: click('Edit'),
    shows: 'text=Profiles to keep',
  },
  {
    name: 'App, health',
    note: 'The numbers of both stores pick what one graph shows',
    path: `${FLUTTER_SHOP}?tab=health`,
    shows: '.graph',
  },
  {
    name: 'App, health on iPhone',
    note: 'The platform is picked once for the graph, the table and the crashes',
    path: `${FLUTTER_SHOP}?tab=health&platform=app_store`,
    shows: '.graph',
  },
  {
    name: 'App, health, crash-free devices',
    note: 'What Crashlytics counts, drawn close up',
    path: `${FLUTTER_SHOP}?tab=health&show=crash_free`,
    shows: '.graph',
  },
  {
    name: 'App, health, crashes over time',
    note: 'The rate against the limit of the store',
    path: `${FLUTTER_SHOP}?tab=health&show=crash_rate`,
    shows: '.graph',
  },
  {
    name: 'App, health on a phone',
    note: 'The numbers stand two and two over the graph',
    path: `${FLUTTER_SHOP}?tab=health`,
    size: 'phone',
    shows: '.graph',
  },
  {
    name: 'App, health without Firebase',
    note: 'Adoption and installed devices from Google Play reports',
    path: `${INTERNAL_ADMIN}?tab=health`,
    waits: 'Installed',
  },
  {
    name: 'App, health of a refused account',
    note: 'The numbers stay, with the reason and its fix above them',
    path: `${NATIVE_PAYMENTS}?tab=health`,
    waits: 'Firebase',
  },
  {
    name: 'App, stores while they are read',
    note: 'Check now answers at once, and the page says when it is done',
    path: `${FLUTTER_SHOP}?tab=releases`,
    act: click('Check now'),
    shows: 'text=Reading now',
  },
  {
    name: 'App, settings',
    note: 'The app, what it signs with, who has access and how long files stay',
    path: `${FLUTTER_SHOP}?tab=settings`,
    shows: 'text=Retention',
  },
  {
    name: 'Give people an app',
    note: 'Several people at once, with what they may do',
    path: `${INTERNAL_ADMIN}?tab=settings`,
    act: click('Add person'),
    shows: '[role=dialog]',
  },
  {
    name: 'Pipeline, setup',
    note: 'Its name, what starts it, its limits and what its file says',
    path: `${NATIVE_PAYMENTS}/pipelines/pipe-demo-004?tab=setup`,
  },
  {
    name: 'Run a build',
    note: 'Branch, commit and options, with the last ones filled in',
    path: IOS,
    act: click('Run build'),
    shows: '[role=dialog]',
  },
  {
    name: 'Health',
    note: 'The period in four numbers, builds per day and each app',
    path: '/health',
  },
  {
    name: 'Health, failing pipelines',
    note: 'The same table by pipeline',
    path: '/health?show=pipelines',
    shows: 'text=Recovered',
  },
  {
    name: 'Health, crashes',
    note: 'One row an app: over a limit or not readable first, each limit drawn',
    path: '/health?tab=crashes',
    shows: 'text=Crashes and ANRs',
  },
  {
    name: 'Health, crashes of 300 apps',
    note: 'The same table, searched, narrowed and 50 rows at a time',
    path: '/health?tab=crashes&demoScenario=portfolio',
    shows: 'text=Over a limit',
  },
  {
    name: 'Health, crashes on a phone',
    note: 'A line for each store under the name of the app',
    path: '/health?tab=crashes',
    size: 'phone',
    shows: 'text=Crashes and ANRs',
  },
  {
    name: 'One crash',
    note: 'Why it crashes, what a device reported, and where it happens',
    path: `${FLUTTER_SHOP}/crashes/google_play/e30ac2191b9b0480379f7836d89c6bc9`,
    shows: 'text=Why it crashes',
  },
  {
    name: 'One crash, before anybody asked an AI',
    note: 'The stack trace first, and one button to have it explained',
    path: `${FLUTTER_SHOP}/crashes/google_play/0474a52329abbdc426715180af1f7089`,
    shows: 'text=Explain with AI',
  },
  {
    name: 'One non-fatal error',
    note: 'An error the app caught: the same page as a crash',
    path: `${FLUTTER_SHOP}/crashes/google_play/902df002bcf5d89476d4a76d8835f315`,
    shows: 'text=Stack trace',
  },
  {
    name: 'One crash on a phone',
    note: 'The same, one under the other',
    path: `${FLUTTER_SHOP}/crashes/google_play/e30ac2191b9b0480379f7836d89c6bc9`,
    size: 'phone',
    shows: 'text=Why it crashes',
  },
  {
    name: 'API tokens',
    note: 'Who each acts as, what it may do and how long it lasts',
    path: '/settings/api-tokens',
  },
  {
    name: 'Runners, each machine',
    note: 'CPU, memory and disk apart, and what each machine lacks',
    path: '/settings/runners',
  },
  {
    name: 'Users',
    note: 'People and service accounts in one table',
    path: '/settings/users',
  },
  {
    name: 'A person',
    note: 'Their role, their apps and what they did, on one page',
    path: '/settings/users',
    act: async (page) => {
      await page.getByRole('link', { name: 'Morgan Lee' }).first().click()
    },
    shows: 'text=Joined',
  },
  {
    name: 'App, builds and pipelines',
    note: 'What makes the builds stands over what it made',
    path: `${FLUTTER_SHOP}?tab=builds`,
  },
  {
    name: 'App, testers',
    note: 'Links to the newest build, who gets it, and what they wrote',
    path: `${FLUTTER_SHOP}?tab=testers`,
    waits: 'QA team',
  },
  {
    name: 'Testers',
    note: 'The groups builds are sent to, and the latest notes on every app',
    path: '/testers',
  },
  {
    name: 'Store accounts, and their apps',
    note: 'What Oore signs in to the stores with, and the apps that use each',
    path: '/settings/store-accounts',
  },
  {
    name: 'AI and agents',
    note: 'How an agent connects, and what explains a failed build',
    path: '/settings/agents',
  },
  {
    name: 'AI on a ChatGPT plan',
    note: 'A company token, and where to get what it needs',
    path: '/settings/agents',
    act: async (page) => {
      await page.getByLabel('Provider').click()
      await page.getByRole('option', { name: 'ChatGPT plan' }).click()
    },
  },
  {
    name: 'General settings',
    note: 'Access from outside and how people sign in',
    path: '/settings/general',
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
    name: 'Command bar, a letter off',
    note: 'A name typed wrong is still found, and the words can be looked for in every build',
    path: '/',
    act: find('flutershop'),
    shows: '[role=dialog]',
  },
  {
    name: 'Run build, one pipeline',
    note: 'Nothing to choose, so the sheet opens at once',
    path: '/?demoScenario=solo',
    act: click('Run build'),
    shows: '.drawer',
  },
  {
    name: 'Run build, 300 apps',
    note: 'Followed apps first, then the ones built last; every app by name',
    path: '/?demoScenario=portfolio',
    act: click('Run build'),
    shows: '[role=dialog]',
  },
  {
    name: 'Keyboard shortcuts',
    note: 'Press ? anywhere; every key can be turned off in Preferences',
    path: '/',
    act: press('?'),
    shows: '[role=dialog]',
  },
  {
    name: 'My notifications',
    note: 'What reaches a person, by email and in this browser',
    path: '/account/notifications',
  },
  {
    name: 'Preferences',
    note: 'Theme, accent, row height, times, sidebar and shortcuts',
    path: '/account/preferences',
  },
  {
    name: 'Office wall',
    note: 'What needs someone, for a screen across the room',
    path: '/wall',
    size: 'wall',
    shows: '.app.wall',
  },
  {
    name: 'Home on a phone',
    note: 'What needs attention first',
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
    name: 'More places on a phone',
    note: 'In the groups the sidebar has',
    path: '/settings/runners',
    size: 'phone',
    act: async (page) => {
      await page.locator('.tabbar .btn').click()
    },
    shows: '[role=menuitem]',
  },
  {
    name: 'A build that is not there',
    note: 'Its name, and the way back',
    path: '/builds/nowhere',
  },
  {
    name: 'Log on a phone',
    note: 'Long lines wrap, and the line that failed is on screen',
    path: '/builds/build-demo-history-4-03?tab=logs&step=build-1&line=9086',
    size: 'phone',
    shows: '.ln.at',
  },
  {
    name: 'App on a phone',
    note: 'The facts in a few lines, then what needs you',
    path: FLUTTER_SHOP,
    size: 'phone',
  },
  {
    name: 'App health on a phone',
    note: 'The same numbers, stacked',
    path: `${FLUTTER_SHOP}?tab=health`,
    size: 'phone',
    shows: 'text=ANRs',
  },
  {
    name: 'Insights, apps on a phone',
    note: 'Whole app names, with how many builds passed under them',
    path: '/health',
    size: 'phone',
    act: downTo('Build success'),
  },
  {
    name: 'Builds on a small phone',
    note: 'A title takes a second line before it is cut',
    path: '/builds',
    size: 'small',
  },
  {
    name: 'Insights on a small phone',
    note: 'What a row says at its end stands under its words',
    path: '/health?show=pipelines',
    size: 'small',
    act: downTo('Build success'),
  },
  {
    name: 'App settings on a small phone',
    note: 'The button stays at the end of its row',
    path: `${FLUTTER_SHOP}?tab=settings`,
    size: 'small',
    act: downTo('Logo'),
  },
  {
    name: 'What a tester sees',
    note: 'The newest build of each app, one press from the phone',
    path: '/',
    as: 'Taylor',
    shows: 'text=Newest',
  },
  {
    name: 'What a tester sees on a phone',
    note: 'Install, apps and builds, and nothing they cannot use',
    path: '/',
    as: 'Taylor',
    size: 'phone',
    shows: 'text=Newest',
  },
  {
    name: 'A build, for a tester',
    note: 'What is new, how to install it, and a note back to the team',
    path: '/builds/build-demo-013',
    as: 'Taylor',
    shows: 'text=Write a note',
  },
  {
    name: 'Home, one app',
    note: 'One person, one app and one phone, with nothing they do not use',
    path: '/?demoScenario=solo',
  },
  {
    name: 'Home, 300 apps',
    note: 'A company: what is wrong anywhere, worst first',
    path: '/?demoScenario=portfolio',
  },
  {
    name: 'Home, a source is down',
    note: 'What did not load is said first; nothing is called fine',
    path: '/?demoScenario=degraded',
    shows: 'text=did not load',
  },
  {
    name: 'Home, before the first build',
    note: 'What is still missing, one orange step at a time',
    path: '/?demoScenario=setup',
    shows: 'text=Before the first build',
  },
  {
    name: 'Apps, 300 of them',
    note: 'The totals are true, and the app is found by name',
    path: '/apps?demoScenario=portfolio',
  },
  {
    name: 'Builds, one app',
    note: 'No column that says the same on every row',
    path: '/builds?demoScenario=solo',
  },
  {
    name: 'Changing a logo',
    note: 'Upload one, or go back to the one from the repository',
    path: `${FLUTTER_SHOP}?tab=settings`,
    act: click('Change logo'),
    shows: '[role=dialog] >> text=Picture',
  },
  {
    name: 'Pipeline menu, a developer of the app',
    note: 'No delete: only the maintainers of the app delete its pipelines',
    path: PAYMENTS_PIPELINE,
    as: 'Morgan',
    act: async (page) => {
      await page.locator('.page').getByLabel('More actions').first().click()
    },
    shows: '[role=menuitem]',
  },
  {
    name: 'Deleting a pipeline',
    note: 'Says that the builds and their files go with it',
    path: IOS,
    act: async (page) => {
      await page.locator('.page').getByLabel('More actions').first().click()
      await page.getByRole('menuitem', { name: 'Delete pipeline' }).click()
    },
    shows: '[role=alertdialog], [role=dialog]',
  },
  {
    name: 'Deleting an app during a rollout',
    note: 'Refused, with what to do first; the app is still there',
    path: `${FLUTTER_SHOP}?tab=settings`,
    act: async (page) => {
      await click('Delete app')(page)
      await page
        .locator('[role=alertdialog], [role=dialog]')
        .getByRole('button', { name: 'Delete app' })
        .click()
    },
  },
  {
    name: 'Release step, who approves it',
    note: 'Maintainers, developers too, or the people who are named',
    path: `${FLUTTER_SHOP}?tab=releases`,
    act: async (page) => {
      await page.getByRole('button', { name: 'Actions for QA' }).click()
      await page.getByRole('menuitem', { name: 'Edit' }).click()
    },
    shows: '[role=dialog]',
  },
  {
    name: 'Slack channel, mentions',
    note: 'Who a message names in Slack, by email and member ID',
    path: '/settings/notifications',
    act: async (page) => {
      await page.getByText('FlutterShop Slack').first().click()
      await click('Edit')(page)
    },
    shows: '[role=dialog]',
  },
  {
    name: 'What a pipeline without a file builds',
    note: 'Version, commands, variables, runner labels and a VM, without the API',
    path: `${INTERNAL_ADMIN}/pipelines/pipe-demo-003?tab=settings`,
    act: click('Change what is built'),
    shows: '[role=dialog]',
  },
]

/**
 * Part `part` of `parts`, which together are all of them. Neighbours go to
 * different parts: screens that take long stand together in the list.
 */
export const share = <T>(all: Array<T>, part: number, parts: number) =>
  all.filter((_, at) => at % parts === part - 1)
