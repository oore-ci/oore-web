import assert from 'node:assert/strict'
import { createOoreClient } from '@oore/client/client'
import { test } from 'bun:test'
import { readMarkers, readStop } from './log-glance'
import { leadIsEnough, leadLine, readLog, startedStep, testLine } from './steps'

const marker = (event, name, status) =>
  `[oore-step] ${JSON.stringify({ event, name, status })}`
const contents = [
  marker('start', 'checkout'),
  'Cloning',
  marker('end', 'checkout', 'succeeded'),
  'between two steps',
  marker('start', 'test'),
  'Card expires',
  'greps for [oore-step] in a file',
  marker('end', 'test', 'succeeded'),
  marker('start', 'build ios'),
  'Compiling',
  "error: No profiles for 'com.acme.app' were found",
  'Command failed',
  marker('end', 'build ios', 'failed'),
  marker('start', 'artifacts'),
  'Nothing to collect',
]
const LOG = contents.map((content, sequence) => ({
  sequence,
  content,
  stream: 'stdout',
}))
const result = (name, status, started_at) => ({
  name,
  status,
  started_at,
  finished_at: started_at + 1,
  duration_ms: 1000,
  exit_code: status === 'failed' ? 65 : 0,
})
const RESULTS = [
  result('checkout', 'succeeded', 1),
  result('test', 'succeeded', 2),
  result('build ios', 'failed', 3),
]

/** A daemon with this log, which reads the whole question or does not. */
function daemon(log, { old = false } = {}) {
  const asked = []
  const api = createOoreClient({
    baseUrl: 'http://oore.test',
    token: 'secret',
    fetch: (input) => {
      const { searchParams: q } = new URL(input.url)
      asked.push(Object.fromEntries(q))
      let at
      const logs = log.filter((line) => {
        at = startedStep(line.content) ?? at
        return (
          line.sequence > Number(q.get('after_sequence') ?? -1) &&
          (old ||
            ((!q.has('step') || at === q.get('step')) &&
              (!q.has('search') || line.content.includes(q.get('search')))))
        )
      })
      return Promise.resolve(
        Response.json({
          logs: logs.slice(0, Number(q.get('limit'))),
          total: logs.length,
        }),
      )
    },
  })
  return { api, asked }
}
const asking = { signal: new AbortController().signal }

test('the markers of a log come without what only mentions them', async () => {
  const { api } = daemon(LOG)
  const markers = await readMarkers(api, 'b1', asking)
  assert.deepEqual(
    markers.map((line) => line.sequence),
    [0, 2, 4, 7, 8, 12, 13],
  )
})

test('an older daemon that sends any line is not taken at its word', async () => {
  const { api, asked } = daemon(LOG, { old: true })
  assert.equal(await readMarkers(api, 'b1', asking), undefined)
  assert.equal(await readStop(api, 'b1', RESULTS, asking), null)
  assert.ok(asked.every((query) => query.search))
})

test('a build that stopped is told by the step it stopped at', async () => {
  const { api, asked } = daemon(LOG)
  const lines = await readStop(api, 'b1', RESULTS, asking)
  assert.deepEqual(
    lines.map((line) => line.sequence),
    [0, 2, 4, 7, 8, 9, 10, 11, 12, 13],
  )
  assert.deepEqual(
    asked.map((query) => query.step),
    [undefined, 'build ios'],
  )
  // The same steps, and the same line of the same step, as the whole log has.
  const some = readLog(lines, RESULTS).steps
  const all = readLog(LOG, RESULTS).steps
  const facts = (steps) =>
    steps.map(({ name, title, status }) => [name, title, status])
  assert.deepEqual(facts(some), facts(all))
  const hint = { line: LOG[10].content, sequence: 10 }
  for (const told of [undefined, null, hint]) {
    assert.deepEqual(leadLine(some, told), leadLine(all, told))
    assert.equal(leadLine(some, told).line, 2)
  }
})

test('a step longer than a page is read to its end', async () => {
  const long = Array.from({ length: 12_000 }, (_, index) => ({
    sequence: 100 + index,
    content: `line ${index}`,
    stream: 'stdout',
  }))
  const log = [
    ...LOG.slice(0, 9),
    ...long,
    { sequence: 20_000, content: marker('end', 'build ios', 'failed') },
  ]
  const { api } = daemon(log)
  const lines = await readStop(api, 'b1', RESULTS, asking)
  assert.equal(readLog(lines, RESULTS).steps[2].lines.length, 12_000)
})

test('the whole log is needed where that step has nothing to say', async () => {
  const silent = LOG.filter(({ sequence }) => sequence < 9 || sequence > 11)
  assert.equal(await readStop(daemon(silent).api, 'b1', RESULTS, asking), null)
  // A log without markers, and a build whose steps left no result.
  const plain = LOG.filter((line) => !line.content.startsWith('[oore-step]'))
  assert.equal(await readStop(daemon(plain).api, 'b1', RESULTS, asking), null)
  assert.equal(await readStop(daemon(LOG).api, 'b1', [], asking), null)
})

test('what points outside of that step needs the whole log', async () => {
  const { api } = daemon(LOG)
  const { steps } = readLog(await readStop(api, 'b1', RESULTS, asking), RESULTS)
  const none = { hint: undefined, test: undefined, quotes: false }
  const enough = (points) => leadIsEnough(steps, { ...none, ...points })
  assert.equal(enough({}), true)
  assert.equal(enough({ hint: { line: 'Compiling', sequence: 9 } }), true)
  assert.equal(enough({ hint: { line: 'Card expires', sequence: 5 } }), false)
  assert.equal(enough({ quotes: true }), false)
  const failure = { name: 'Card expires', step: 'test' }
  assert.equal(testLine(steps, failure), undefined)
  assert.equal(enough({ test: failure }), false)
  assert.equal(
    enough({ test: { name: 'com.acme.app', step: 'build ios' } }),
    true,
  )
})
