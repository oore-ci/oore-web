import assert from 'node:assert/strict'
import { createOoreClient } from '@oore/client/client'
import { afterEach, beforeEach, jest, test } from 'bun:test'
import { followLog } from './follow-log'

// Nothing here waits for a clock: the timers are the test's own.
const before = {
  document: globalThis.document,
  requestAnimationFrame: globalThis.requestAnimationFrame,
  cancelAnimationFrame: globalThis.cancelAnimationFrame,
}
const immediate = globalThis.setImmediate
let page
beforeEach(() => {
  jest.useFakeTimers()
  const heard = new Set()
  page = {
    hidden: false,
    addEventListener: (_, run) => heard.add(run),
    removeEventListener: (_, run) => heard.delete(run),
    turn: (hidden) => {
      page.hidden = hidden
      for (const run of heard) run()
    },
  }
  globalThis.document = page
  globalThis.requestAnimationFrame = (run) => setTimeout(run, 0)
  globalThis.cancelAnimationFrame = clearTimeout
})
afterEach(() => {
  jest.useRealTimers()
  Object.assign(globalThis, before)
})

/** Lets what has already been answered be read. */
const settle = async () => {
  for (let turn = 0; turn < 20; turn += 1) {
    await new Promise((resolve) => immediate(resolve))
  }
}
const pass = async (ms) => {
  for (let left = ms; left > 0; left -= 500) {
    jest.advanceTimersByTime(Math.min(left, 500))
    await settle()
  }
}

const line = (sequence) => ({
  sequence,
  content: `line ${sequence}`,
  stream: 'stdout',
})
const lines = (from, to) =>
  Array.from({ length: to - from }, (_, index) => line(from + index))

/** A daemon with one build, and what was asked of it. */
function daemon(stored) {
  const it = {
    stored,
    reads: [],
    streams: [],
    refuses: 0,
    noStream: 0,
    dead: 0,
  }
  const refusal = (status) =>
    Response.json({ code: 'no', error: 'No' }, { status })
  it.api = createOoreClient({
    baseUrl: 'http://oore.test',
    token: 'secret',
    fetch: (input, init) => {
      const request = new Request(input, init)
      const url = new URL(request.url)
      const isStream = url.pathname.endsWith('/stream')
      if (it.dead) {
        it.dead -= 1
        // The connection takes the question and nothing comes back.
        return new Promise((_, reject) => {
          const { signal } = request
          signal.addEventListener('abort', () => reject(signal.reason))
        })
      }
      if (it.refuses) {
        it[isStream ? 'streams' : 'reads'].push({ refused: true })
        return Promise.resolve(refusal(it.refuses))
      }
      if (!isStream) {
        const after = Number(url.searchParams.get('after_sequence') ?? -1)
        const search = url.searchParams.get('search') ?? ''
        const found = it.stored.filter(
          (each) => each.sequence > after && each.content.includes(search),
        )
        const logs = url.searchParams.has('tail')
          ? found.slice(-1)
          : found.slice(0, Number(url.searchParams.get('limit')))
        it.reads.push({ after, sent: logs.length })
        return Promise.resolve(Response.json({ logs, total: it.stored.length }))
      }
      if (it.noStream) {
        it.streams.push({ refused: true })
        return Promise.resolve(refusal(it.noStream))
      }
      const from = request.headers.get('Last-Event-ID')
      let to
      const body = new ReadableStream({
        start: (controller) => {
          to = controller
        },
      })
      const write = (text) => to.enqueue(new TextEncoder().encode(text))
      const stream = {
        from: from === null ? undefined : Number(from),
        aborted: false,
        log: (each) =>
          write(
            `event: log\nid: ${each.sequence}\ndata: ${JSON.stringify(each)}\n\n`,
          ),
        done: (reason) => {
          write(`event: done\ndata: ${reason}\n\n`)
          to.close()
        },
        alive: () => write(':\n\n'),
      }
      request.signal.addEventListener('abort', () => {
        stream.aborted = true
        try {
          to.error(request.signal.reason)
        } catch {
          // It has ended.
        }
      })
      it.streams.push(stream)
      const answer = new Response(body, {
        headers: { 'content-type': 'text/event-stream' },
      })
      if (!it.holds) return Promise.resolve(answer)
      return new Promise((resolve) => {
        const { alive } = stream
        stream.alive = () => {
          alive()
          resolve(answer)
        }
      })
    },
  })
  return it
}

async function following(it, glance = false) {
  const seen = { lines: [], read: 0, done: 0, signedOut: 0 }
  seen.stop = followLog(it.api, 'b1', {
    glance,
    onRead: () => {
      seen.read += 1
    },
    onLines: (all) => {
      seen.lines = all.map((each) => each.sequence)
    },
    onDone: () => {
      seen.done += 1
    },
    onSignedOut: () => {
      seen.signedOut += 1
    },
  })
  await settle()
  return seen
}
const upTo = (count) => Array.from({ length: count }, (_, index) => index)

test('the log is read once and streamed from its last line', async () => {
  const it = daemon(lines(0, 7000))
  const seen = await following(it)
  assert.deepEqual(it.reads, [
    { after: -1, sent: 5000 },
    { after: 4999, sent: 2000 },
  ])
  assert.deepEqual(
    it.streams.map((stream) => stream.from),
    [6999],
  )
  it.streams[0].log(line(7000))
  await settle()
  await pass(500)
  assert.deepEqual(seen.lines, upTo(7001))
  // The daemon was heard, so nobody asks on a timer any more.
  await pass(10_000)
  assert.equal(it.reads.length, 2)
  seen.stop()
})

test('a tab that was hidden reads only what it missed', async () => {
  const it = daemon(lines(0, 3000))
  const seen = await following(it)
  it.streams[0].alive()
  await settle()
  page.turn(true)
  await pass(6000)
  assert.equal(it.streams[0].aborted, true)

  it.stored = lines(0, 3020)
  page.turn(false)
  await settle()
  assert.deepEqual(it.reads.slice(1), [{ after: 2949, sent: 70 }])
  assert.equal(it.streams.length, 2)
  assert.equal(it.streams[1].from, 3019)
  assert.deepEqual(seen.lines, upTo(3020))
  seen.stop()
})

test('a glance at another tab keeps the stream', async () => {
  const it = daemon(lines(0, 10))
  const seen = await following(it)
  page.turn(true)
  await pass(3000)
  page.turn(false)
  await pass(6000)
  assert.equal(it.streams.length, 1)
  assert.equal(it.streams[0].aborted, false)
  seen.stop()
})

test('a log whose middle was dropped meanwhile is read whole again', async () => {
  const it = daemon(lines(0, 2000))
  const seen = await following(it)
  page.turn(true)
  await pass(6000)
  it.stored = [...lines(0, 1001), ...lines(9000, 9100)]
  page.turn(false)
  await settle()
  assert.deepEqual(it.reads.slice(-2), [
    { after: 1949, sent: 100 },
    { after: -1, sent: 1101 },
  ])
  assert.equal(seen.lines.at(-1), 9099)
  assert.equal(it.streams.at(-1).from, 9099)
  seen.stop()
})

test('the end of the five minutes is not the end of the build', async () => {
  const it = daemon(lines(0, 100))
  const seen = await following(it)
  it.streams[0].alive()
  await pass(15_000)
  it.streams[0].done('authorization_ended')
  await pass(2000)
  assert.equal(seen.done, 0)
  assert.equal(it.streams.length, 2)
  assert.equal(it.streams[1].from, 99)

  it.streams[1].log(line(100))
  it.streams[1].done('build_finished')
  await pass(500)
  assert.equal(seen.done, 1)
  assert.deepEqual(seen.lines, upTo(101))
  await pass(60_000)
  assert.equal(it.streams.length, 2)
  seen.stop()
})

test('a silent stream is dropped and opened again from the last line', async () => {
  const it = daemon(lines(0, 100))
  const seen = await following(it)
  it.streams[0].log(line(100))
  await pass(30_000)
  it.streams[0].alive()
  await pass(39_000)
  assert.equal(it.streams[0].aborted, false)
  it.stored = lines(0, 101)
  await pass(3000)
  assert.equal(it.streams[0].aborted, true)
  assert.equal(it.streams.length, 2)
  assert.equal(it.streams[1].from, 100)
  assert.equal(seen.done, 0)
  seen.stop()
})

test('a connection that died while the tab was hidden is given up', async () => {
  const it = daemon(lines(0, 100))
  const seen = await following(it)
  page.turn(true)
  await pass(6000)
  it.stored = lines(0, 150)
  it.dead = 1
  page.turn(false)
  await pass(9000)
  assert.equal(seen.lines.length, 100)
  await pass(4000)
  assert.deepEqual(seen.lines, upTo(150))
  assert.equal(it.streams.at(-1).from, 149)
  seen.stop()
})

test('a stream that begins with its first sign of life is waited for', async () => {
  const it = daemon(lines(0, 100))
  it.holds = true
  const seen = await following(it)
  await pass(15_000)
  it.streams[0].alive()
  await settle()
  const { length } = it.reads
  await pass(14_000)
  assert.equal(it.streams.length, 1)
  assert.equal(it.streams[0].aborted, false)
  assert.equal(it.reads.length, length)
  seen.stop()
})

test('a session that was revoked ends, and nothing is asked again', async () => {
  const it = daemon(lines(0, 100))
  const seen = await following(it)
  it.refuses = 401
  it.streams[0].done('authorization_ended')
  await pass(120_000)
  assert.equal(seen.signedOut, 1)
  assert.equal(seen.done, 0)
  assert.equal(it.reads.filter((read) => read.refused).length, 1)
  assert.equal(it.streams.length, 1)
})

test('streams that keep ending are opened less and less often', async () => {
  const it = daemon(lines(0, 100))
  const seen = await following(it)
  for (let ms = 0; ms < 120_000; ms += 500) {
    const open = it.streams.at(-1)
    if (!open.over) {
      open.over = true
      open.done('authorization_ended')
    }
    await pass(500)
  }
  // 1 + 2 + 4 + 8 + 16 + 30 + 30 seconds and so on, up to half less.
  assert.ok(it.streams.length >= 6 && it.streams.length <= 13)
  seen.stop()
})

test('a build that ended while the tab was hidden shows its end', async () => {
  const it = daemon(lines(0, 100))
  const seen = await following(it)
  page.turn(true)
  await pass(6000)
  it.stored = lines(0, 180)
  page.turn(false)
  await settle()
  it.streams.at(-1).done('build_finished')
  await settle()
  assert.deepEqual(seen.lines, upTo(180))
  assert.equal(seen.done, 1)
  seen.stop()
})

test('without a stream the log is asked for on a timer', async () => {
  const it = daemon(lines(0, 100))
  it.noStream = 404
  const seen = await following(it)
  it.stored = lines(0, 160)
  await pass(3000)
  assert.deepEqual(seen.lines, upTo(160))
  await pass(60_000)
  assert.equal(it.streams.length, 1)
  assert.ok(it.reads.length > 20)
  // One was on its way when the page went to another build.
  await pass(2500)
  jest.advanceTimersByTime(2500)
  const { read } = seen
  seen.stop()
  await settle()
  assert.equal(seen.read, read)
  const { length } = it.reads
  await pass(10_000)
  assert.equal(it.reads.length, length)
})

test('a log nobody reads is followed by its markers alone', async () => {
  const mark = (sequence, name) => ({
    ...line(sequence),
    content: `[oore-step] ${JSON.stringify({ event: 'start', name })}`,
  })
  const it = daemon([mark(0, 'checkout'), ...lines(1, 9000)])
  const seen = await following(it, true)
  assert.deepEqual(
    it.reads.map((read) => read.sent),
    [1, 1],
  )
  assert.deepEqual(seen.lines, [0])
  assert.equal(it.streams[0].from, 8999)

  it.streams[0].log(line(9000))
  it.streams[0].log(mark(9001, 'test'))
  await settle()
  await pass(500)
  assert.deepEqual(seen.lines, [0, 9001])
  seen.stop()
})
