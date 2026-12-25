import assert from 'node:assert/strict'
import { test } from 'bun:test'

import {
  failureLine,
  leadLine,
  leadStep,
  logLines,
  logText,
  quotedLine,
  readLog,
  releasesOf,
  silentCause,
  stepTitle,
  testLine,
  timeline,
} from './steps'

const marker = (event, name, more) =>
  `[oore-step] ${JSON.stringify({ event, name, ...more })}`
const lines = (...contents) =>
  contents.map((content, sequence) => ({
    content,
    sequence,
    stream: 'stdout',
  }))

test('runner steps and numbered commands get readable names', () => {
  assert.equal(stepTitle('checkout'), 'Check out code')
  assert.equal(stepTitle('build-1', ['build-1']), 'Build')
  assert.equal(stepTitle('build-1', ['build-1', 'build-2']), 'Build 1')
  assert.equal(stepTitle('Run tests'), 'Run tests')
})

test('markers split the log into steps and are not shown', () => {
  const { steps, loose } = readLog(
    lines(
      marker('start', 'checkout', { command: 'git fetch' }),
      'Fetching origin',
      marker('end', 'checkout', { status: 'succeeded' }),
      'between steps',
      marker('start', 'build-1'),
      '$ flutter build apk',
      '[oore-step] not json',
    ),
    [
      {
        name: 'checkout',
        status: 'succeeded',
        started_at: 100,
        finished_at: 104,
        duration_ms: 4000,
      },
    ],
  )
  assert.deepEqual(
    steps.map((step) => [
      step.title,
      step.status,
      step.lines.map((line) => line.content),
    ]),
    [
      ['Check out code', 'succeeded', ['Fetching origin']],
      ['Build', 'running', ['$ flutter build apk', '[oore-step] not json']],
    ],
  )
  assert.equal(steps[0].command, 'git fetch')
  assert.deepEqual(
    loose.map((line) => line.content),
    ['between steps'],
  )
})

test('a running step lasts until now on the time axis', () => {
  const { steps } = readLog(lines(marker('start', 'build-1')), [
    {
      name: 'checkout',
      status: 'succeeded',
      started_at: 100,
      finished_at: 104,
      duration_ms: 4000,
    },
  ])
  assert.deepEqual(
    timeline(steps, 100, 130).map((step) => [
      step.id,
      step.state,
      step.start,
      step.duration,
    ]),
    [
      ['checkout', 'ok', 0, 4000],
      ['build-1', 'run', 4000, 26_000],
    ],
  )
})

test('errors are marked only in a step that failed, and colour codes go', () => {
  const output = lines(
    marker('start', 'test'),
    '$ flutter test',
    '\u001b[31mExpected: declined\u001b[0m',
    'error: 2 tests failed',
    '[oore-tests] 47 tests',
    marker('end', 'test', { status: 'failed' }),
  )
  const [step] = readLog(output, []).steps
  assert.deepEqual(
    logLines(step).map((line) => [line.n, line.kind, line.text]),
    [
      [1, 'cmd', '$ flutter test'],
      [2, 'err', 'Expected: declined'],
      [3, 'err', 'error: 2 tests failed'],
      [4, 'dim', '[oore-tests] 47 tests'],
    ],
  )
  assert.equal(failureLine(step), 'error: 2 tests failed')

  const [passed] = readLog(
    output.with(5, {
      content: marker('end', 'test', { status: 'succeeded' }),
      sequence: 5,
      stream: 'stdout',
    }),
    [],
  ).steps
  assert.deepEqual(
    logLines(passed).map((line) => line.kind),
    ['cmd', undefined, undefined, 'dim'],
  )
  assert.equal(failureLine(passed), undefined)
})

test('combined SGR, non-error colour, and CSI control sequences strip cleanly', () => {
  const output = lines(
    marker('start', 'build-1'),
    '\u001b[1;2mDownloading dependencies\u001b[0m',
    '\u001b[?25l\u001b[2KCompiling sources',
    '\u001b[32mPASS unit suite\u001b[0m',
    '\u001b[1;31mCompiler exited with code 1\u001b[0m',
    'error: build failed',
    marker('end', 'build-1', { status: 'failed' }),
  )
  const [step] = readLog(output, []).steps

  assert.deepEqual(
    logLines(step).map((line) => [line.n, line.kind, line.text]),
    [
      [1, 'dim', 'Downloading dependencies'],
      [2, undefined, 'Compiling sources'],
      [3, undefined, 'PASS unit suite'],
      [4, 'err', 'Compiler exited with code 1'],
      [5, 'err', 'error: build failed'],
    ],
  )
  assert.equal(failureLine(step), 'error: build failed')
  assert.equal(
    logText(output),
    [
      'Downloading dependencies',
      'Compiling sources',
      'PASS unit suite',
      'Compiler exited with code 1',
      'error: build failed',
    ].join('\n'),
  )
})

test('a build leads with the log that says why, even of a silent step', () => {
  const output = lines(
    marker('start', 'build-1'),
    'lib/a.dart:4:2: Error: No such method',
    'FAILURE: Build failed with an exception.',
    marker('end', 'build-1', { status: 'failed' }),
    marker('start', 'publish-play'),
    marker('end', 'publish-play', { status: 'failed' }),
  )
  const { steps } = readLog(output, [])
  assert.equal(leadStep(steps)?.name, 'build-1')
  assert.equal(
    leadLine(steps, undefined)?.text,
    'lib/a.dart:4:2: Error: No such method',
  )
  assert.equal(
    silentCause(steps),
    'Upload to Google Play stopped and wrote nothing',
  )
  assert.equal(silentCause(steps.slice(0, 1)), undefined)
  assert.equal(leadStep([]), undefined)
})

test('steps that have not begun follow, for as long as they usually take', () => {
  const { steps } = readLog(lines(marker('start', 'build-1')), [])
  const drawn = timeline(steps, 1000, 1010, [
    { name: 'checkout', duration: 4000 },
    { name: 'build-1', duration: 60_000 },
    { name: 'artifacts', duration: 5000 },
  ])
  assert.deepEqual(
    drawn.map((step) => [step.id, step.state, step.start, step.duration]),
    [
      ['build-1', 'run', 0, 10_000],
      ['checkout', 'wait', 60_000, 4000],
      ['artifacts', 'wait', 64_000, 5000],
    ],
  )
})

const flutterTest = readLog(
  lines(
    marker('start', 'test'),
    '$ flutter test',
    '00:05 +38 -1: test/a_test.dart: Card expires [E]',
    '  Expected: declined',
    '    Actual: pending',
    '00:09 +41 -2: test/b_test.dart: Retries [E]',
    '  TimeoutException after 0:00:05.000000: Future not completed',
    '00:11 +44 -2: Some tests failed.',
    'Build failed: flutter test exited with code 1',
    marker('end', 'test', { status: 'failed' }),
  ),
  [],
).steps

test('a failed test is marked with what it said, and "failed" is not', () => {
  assert.deepEqual(
    logLines(flutterTest[0]).map((line) => line.kind),
    ['cmd', 'err', 'err', 'err', 'err', 'err', undefined, undefined],
  )
  assert.deepEqual(testLine(flutterTest, { name: 'Retries', step: 'other' }), {
    step: 'test',
    line: 5,
  })
  assert.equal(
    testLine(flutterTest, { name: 'Unknown', step: 'test' }),
    undefined,
  )
})

test('"Build failed" is marked when nothing says more', () => {
  const [step] = readLog(
    lines(
      marker('start', 'b'),
      'Building',
      'Build failed: exited with code 1',
      marker('end', 'b', { status: 'failed' }),
    ),
    [],
  ).steps
  assert.deepEqual(
    logLines(step).map((line) => line.kind),
    [undefined, 'err'],
  )
})

test('the log opens on the line the daemon found, or on a better one', () => {
  const { steps } = readLog(
    lines(
      marker('start', 'b'),
      'e: Slots.kt:42 Unresolved reference',
      'e: Slots.kt:57 Type mismatch',
      'No space left on device',
      "Execution failed for task ':app:compile'.",
      marker('end', 'b', { status: 'failed' }),
    ),
    [],
  )
  // Its first of two, which follow each other.
  assert.equal(leadLine(steps, undefined)?.line, 1)
  assert.deepEqual(
    leadLine(steps, { line: 'No space left on device', sequence: 3 }),
    { step: 'b', line: 3, text: 'No space left on device' },
  )
  assert.equal(
    leadLine(steps, {
      line: "Execution failed for task ':app:compile'.",
      sequence: 4,
    })?.line,
    1,
  )
  assert.equal(leadLine(steps, { line: 'Gone', sequence: 99 })?.line, 1)
  assert.deepEqual(quotedLine(steps, '  e: Slots.kt:57 Type…'), {
    step: 'b',
    line: 2,
  })
  assert.equal(quotedLine(steps, ' '), undefined)
})

test('a progress bar leaves only what it wrote last', () => {
  assert.equal(logText(lines('10%\r50%\r100%', 'done\r')), '100%\ndone')
})

test('releasing a rehearsal names every store it sends to', () => {
  assert.deepEqual(releasesOf(['publish-play', 'publish-app-store']), [
    { step: 'publish-play', to: 'Google Play and App Store Connect' },
    { step: 'publish-app-store', to: 'App Store Connect' },
  ])
})
