import assert from 'node:assert/strict'
import { test } from 'bun:test'
import {
  buildChanges,
  buildEditOf,
  buildError,
  patterns,
} from './pipeline-build.ts'

const pipeline = (settings) => ({
  execution_config: {
    platforms: ['android'],
    commands: { pre_build: ['flutter pub get'], build: [], post_build: [] },
    platform_commands: { android: 'flutter build apk --debug' },
    artifact_patterns: ['build/app/outputs/flutter-apk/*.apk'],
    flutter_version: '3.41.0',
    ...settings,
  },
})

test('an edit starts from the command and files the pipeline has', () => {
  assert.deepEqual(buildEditOf(pipeline({})), {
    commands: [{ platform: 'android', command: 'flutter build apk --debug' }],
    files: 'build/app/outputs/flutter-apk/*.apk',
    flutter: '3.41.0',
    before: 'flutter pub get',
    build: '',
    after: '',
    variables: '',
    labels: '',
    offset: 0,
    vm: false,
  })
  assert.deepEqual(
    buildEditOf(
      pipeline({ platforms: ['ios', 'android', 'web'], platform_commands: {} }),
    ).commands,
    [
      { platform: 'android', command: '' },
      { platform: 'ios', command: '' },
    ],
  )
})

test('files are split on commas, but not inside braces', () => {
  assert.deepEqual(patterns(' a/*.apk, b/**/*.{aab,apk} ,, c '), [
    'a/*.apk',
    'b/**/*.{aab,apk}',
    'c',
  ])
  assert.deepEqual(patterns(''), [])
})

const changed = (stored, edit) => {
  const now = pipeline(stored)
  return buildChanges(now, { ...buildEditOf(now), ...edit }).execution_config
}

test('saving changes what was edited and keeps the rest', () => {
  const stored = { platform_build_args: { android: ['--split-per-abi'] } }
  assert.deepEqual(
    changed(stored, {
      commands: [{ platform: 'android', command: ' flutter build appbundle ' }],
      files: 'build/app/outputs/bundle/release/*.aab',
    }),
    {
      ...pipeline(stored).execution_config,
      platform_commands: { android: 'flutter build appbundle' },
      artifact_patterns: ['build/app/outputs/bundle/release/*.aab'],
      env: undefined,
      runs_on: [],
      build_number_offset: 0,
      isolation: 'host',
    },
  )
})

test('an emptied command goes back to Oore’s own, and a version to the repository’s', () => {
  const sent = changed(
    {},
    { commands: [{ platform: 'android', command: ' ' }], flutter: ' ' },
  )
  assert.equal(sent.platform_commands.android, undefined)
  assert.equal(sent.flutter_version, null)
})

test('commands, variables and labels are sent one by one', () => {
  const sent = changed(
    {},
    {
      before: 'flutter pub get\n\n flutter analyze ',
      variables: 'FLAVOR=staging\nURL = https://a.dev/?q=1',
      labels: 'macos, Xcode-16',
      offset: 500,
      vm: true,
    },
  )
  assert.deepEqual(sent.commands.pre_build, [
    'flutter pub get',
    'flutter analyze',
  ])
  assert.deepEqual(sent.env, [
    { key: 'FLAVOR', value: 'staging' },
    { key: 'URL', value: 'https://a.dev/?q=1' },
  ])
  assert.deepEqual(sent.runs_on, ['macos', 'xcode-16'])
  assert.equal(sent.build_number_offset, 500)
  assert.equal(sent.isolation, 'vm')
})

test('a stored command or value of several lines is not taken apart', () => {
  const stored = {
    commands: { pre_build: ['if a\nthen b\nfi'], build: [], post_build: [] },
    env: [{ key: 'NOTE', value: 'one\ntwo' }],
  }
  const sent = changed(stored, { vm: true })
  assert.deepEqual(sent.commands, stored.commands)
  assert.deepEqual(sent.env, stored.env)
  assert.equal(
    buildError(pipeline(stored), buildEditOf(pipeline(stored))),
    undefined,
  )
})

test('a variable without a name is refused', () => {
  const now = pipeline({})
  const edit = { ...buildEditOf(now), variables: 'staging' }
  assert.equal(buildError(now, edit)[0], 'variables')
})
