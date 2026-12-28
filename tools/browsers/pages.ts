// Every address of the demo that a browser is taken to.
const APP = '/apps/proj-demo-001'
const ANDROID = `${APP}/pipelines/pipe-demo-001`
const IOS = `${APP}/pipelines/pipe-demo-002`

export const PAGES = [
  '/',
  '/wall',
  '/apps',
  APP,
  `${APP}?tab=builds`,
  `${APP}?tab=settings`,
  `${APP}?tab=releases`,
  `${APP}?tab=stores`,
  `${APP}?tab=settings&part=signing`,
  `${APP}?tab=settings&part=app`,
  ANDROID,
  `${ANDROID}?tab=settings`,
  `${IOS}?tab=settings`,
  '/builds/build-demo-001',
  '/builds/build-demo-004',
  '/builds/build-demo-007',
  '/builds/build-demo-010',
  '/releases',
  '/releases/rel-demo-001',
  '/approvals',
  '/insights',
  '/insights?tab=trends',
  '/insights?tab=stores',
  '/account',
  '/settings/general',
  '/settings/audit-log',
  '/settings/runners',
  '/settings/api-tokens',
  '/settings/notifications',
  '/settings/secrets',
  '/settings/sources',
  '/settings/artifacts',
  '/settings/testers',
  '/settings/updates',
  '/settings/users',
  '/settings/users/usr-demo-dev-003',
  '/nowhere',
]

export const SIZES = [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 820, height: 1180 },
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
  { width: 3440, height: 1440 },
]
