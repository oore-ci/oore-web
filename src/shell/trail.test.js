import { expect, test } from 'bun:test'
import { trailOf } from './trail'

const page = (over) => ({
  name: '#46',
  title: 'Build #46',
  thing: true,
  acts: () => [],
  ...over,
})
const titles = (steps) => steps.map((step) => step.title)

test('the way to a build goes through its app, to that app’s builds', () => {
  const trail = trailOf(
    '/builds/b1',
    page({
      app: 'NativePayments',
      appId: 'p1',
      crumbs: [{ title: 'Builds', href: '/builds' }],
    }),
    'owner',
  )
  expect(trail).toEqual([
    { title: 'NativePayments', href: '/apps/p1' },
    { title: 'Builds', href: '/apps/p1?tab=builds' },
    { title: '#46' },
  ])
})

test('without its app a build is under every build', () => {
  expect(titles(trailOf('/builds/b1', page(), 'owner'))).toEqual([
    'Builds',
    '#46',
  ])
})

test('an app and a pipeline are under Apps', () => {
  const app = { app: 'NativePayments', appId: 'p1', name: 'NativePayments' }
  expect(titles(trailOf('/apps/p1', page(app), 'owner'))).toEqual([
    'Apps',
    'NativePayments',
  ])
  const crumbs = [
    { title: 'Apps', href: '/apps' },
    { title: 'NativePayments', href: '/apps/p1' },
  ]
  expect(
    titles(
      trailOf(
        '/apps/p1/pipelines/x',
        page({ name: 'Release', crumbs }),
        'owner',
      ),
    ),
  ).toEqual(['Apps', 'NativePayments', 'Release'])
})

test('a place itself has no way to it, a settings page says Settings', () => {
  expect(trailOf('/builds', page({ name: 'Builds' }), 'owner')).toEqual([])
  expect(
    titles(trailOf('/settings/runners', page({ name: 'Runners' }), 'owner')),
  ).toEqual(['Settings', 'Runners'])
})
