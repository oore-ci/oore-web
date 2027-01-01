import assert from 'node:assert/strict'
import { test } from 'bun:test'
import { broken, offers, pipelineRequest } from './add-pipeline.ts'

const file = (path, more = {}) => ({
  path,
  valid: true,
  errors: [],
  workflows: [],
  suggested_name: 'Release',
  pipelines: [],
  seen_at: 0,
  ...more,
})
const flutter = (platforms) => ({
  flutter: true,
  platforms,
  config_files: [],
  reference: 'main',
})

test('a Flutter app with no file is offered what builds without signing', () => {
  const found = offers([], flutter(['ios', 'android']))
  assert.deepEqual(
    found.map((offer) => [offer.title, offer.runsNow]),
    [
      ['Android test app', true],
      ['iOS app, unsigned', true],
    ],
  )
  assert.deepEqual(offers([], { ...flutter(['android']), flutter: false }), [])
  assert.deepEqual(offers([], null), [])
})

test('the repository’s valid files come before the starters', () => {
  const found = offers(
    [
      file('.oore.yaml', { workflows: ['qa', 'store'] }),
      file('.oore/broken.yaml', { valid: false }),
    ],
    flutter(['macos']),
  )
  assert.deepEqual(
    found.map((offer) => offer.title),
    ['.oore.yaml', 'macOS app'],
  )
  assert.deepEqual(found[0].workflows, ['qa', 'store'])
  assert.equal(found[0].runsNow, false)
})

test('a starter is sent as settings Oore keeps, not as a file', () => {
  const [android, macos] = offers([], flutter(['android', 'macos']))
  assert.deepEqual(
    pipelineRequest({
      offer: android,
      path: '',
      name: ' Debug ',
      workflow: '',
    }),
    {
      name: 'Debug',
      execution_config: {
        platforms: ['android'],
        commands: { pre_build: [], build: [], post_build: [] },
        platform_commands: { android: 'flutter build apk --debug' },
        artifact_patterns: ['build/app/outputs/flutter-apk/*.apk'],
      },
      concurrency: { cancel_previous: true },
    },
  )
  const sent = pipelineRequest({
    offer: macos,
    path: '',
    name: macos.name,
    workflow: '',
  })
  assert.deepEqual(sent.execution_config.platform_commands, {})
  assert.equal(sent.config_path, undefined)
})

test('another app is offered the first builds the server proposes', () => {
  const [android] = offers([], {
    ...flutter(['android', 'ios']),
    flutter: false,
    framework: 'react_native',
    starters: [
      {
        platform: 'android',
        prepare: [{ name: 'Install packages', run: 'npm ci' }],
        build: 'cd android && ./gradlew app:assembleRelease',
        artifacts: ['android/app/build/outputs/apk/**/*.apk'],
      },
    ],
  })
  assert.equal(android.title, 'Android test app')
  const { execution_config } = pipelineRequest({
    offer: android,
    path: '',
    name: android.name,
    workflow: '',
  })
  assert.deepEqual(execution_config.commands.pre_build, ['npm ci'])
  assert.deepEqual(execution_config.platform_commands, {
    android: 'cd android && ./gradlew app:assembleRelease',
  })
  assert.deepEqual(execution_config.artifact_patterns, [
    'android/app/build/outputs/apk/**/*.apk',
  ])
})

test('a file is sent by its path, with a workflow only when it has that one', () => {
  const [found] = offers([file('.oore.yaml', { workflows: ['qa', 'store'] })])
  const ask = { offer: found, path: 'ignored.yaml', name: 'Release' }
  assert.deepEqual(pipelineRequest({ ...ask, workflow: 'store' }), {
    name: 'Release',
    config_path: '.oore.yaml',
    workflow: 'store',
  })
  assert.equal(
    pipelineRequest({ ...ask, workflow: 'gone' }).workflow,
    undefined,
  )
  assert.equal(
    pipelineRequest({
      offer: undefined,
      path: ' ci.yaml ',
      name: 'CI',
      workflow: '',
    }).config_path,
    'ci.yaml',
  )
})

test('nothing is sent while the name or the file is missing', () => {
  const [android] = offers([], flutter(['android']))
  const typed = { offer: undefined, workflow: '' }
  assert.equal(pipelineRequest({ ...typed, path: '', name: 'CI' }), undefined)
  assert.equal(
    pipelineRequest({ ...typed, path: 'a.yaml', name: ' ' }),
    undefined,
  )
  assert.equal(
    pipelineRequest({ offer: android, path: '', name: '', workflow: '' }),
    undefined,
  )
})

test('a file that cannot build is named with the first thing to fix', () => {
  const files = [
    file('.oore/release.yaml'),
    file('.oore/ci.yaml', { valid: false, errors: ['No platforms', 'More'] }),
  ]
  assert.deepEqual(broken(files), [
    { path: '.oore/ci.yaml', error: 'No platforms' },
  ])
})
