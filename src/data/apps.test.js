import { expect, test } from 'bun:test'
import { aboutApp, appBody, appEdit, appLines } from './apps'

const app = (id, over) => ({
  id,
  name: id,
  platforms: [],
  is_favorite: false,
  ...over,
})

test('followed apps lead, then the ones built last', () => {
  const lines = appLines(
    [
      app('old', { last_build_at: 10 }),
      app('new', { last_build_at: 90 }),
      app('mine', { is_favorite: true }),
    ],
    [],
  )
  expect(lines.map((line) => line.project.id)).toEqual(['mine', 'new', 'old'])
})

test('a result is never paired with the time of another build', () => {
  const shop = app('shop', { last_build_at: 500 })
  const summary = {
    project_id: 'shop',
    last_status: 'succeeded',
    last_finished_at: 300,
    totals: { success_rate: 0.8 },
  }
  const queued = { project_id: 'shop', status: 'queued' }
  const [line] = appLines([shop], [summary], [queued])
  expect(line.last).toEqual({ status: 'succeeded', at: 300 })
})

test('an app the summary leaves out is told by its own builds', () => {
  const ended = (status, finished_at) => ({
    project_id: 'quiet',
    status,
    finished_at,
  })
  const [quiet, unknown] = appLines(
    [app('quiet', { last_build_at: 40 }), app('unknown', { last_build_at: 5 })],
    [],
    [ended('succeeded', 30), ended('failed', 40)],
  )
  expect(quiet.last).toEqual({ status: 'failed', at: 40 })
  expect(quiet.passed).toBeUndefined()
  expect(unknown.last).toBeUndefined()
})

test('what users have comes before where the code is', () => {
  expect(
    aboutApp(
      app('shop', {
        live_version: '2.5.0',
        platforms: ['android', 'ios'],
        repository_full_name: 'acme/shop',
      }),
    ),
  ).toBe('Live 2.5.0 · Android, iOS · acme/shop')
})

test('a newer daemon says itself how the last finished build ended', () => {
  const summary = {
    project_id: 'shop',
    last_status: 'succeeded',
    last_finished_at: 300,
    totals: { success_rate: 0.8 },
  }
  const [line] = appLines(
    [
      app('shop', {
        last_build_at: 500,
        last_build_status: 'timed_out',
        last_build_finished_at: 290,
      }),
    ],
    [summary],
    [{ project_id: 'shop', status: 'succeeded', finished_at: 310 }],
  )
  expect(line.last).toEqual({ status: 'timed_out', at: 290 })
  expect(line.passed).toBe(0.8)
})

test('an answer that was not changed is left out, a cleared one is empty', () => {
  const none = appEdit(app('Shop', { auto_add_pipelines: true }))
  expect(appBody(none, { ...none, name: 'Store ', branch: ' ' })).toEqual({
    name: 'Store',
    auto_add_pipelines: true,
  })
  const was = { ...none, description: 'Sells', branch: 'main' }
  expect(appBody(was, { ...was, description: '', branch: 'dev ' })).toEqual({
    name: 'Shop',
    description: '',
    default_branch: 'dev',
    auto_add_pipelines: true,
  })
})
