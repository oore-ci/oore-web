import assert from 'node:assert/strict'
import { test } from 'bun:test'
import { shareLive } from './live-tabs'

/** Some tabs of one browser, whose streams connect at once. */
function browser() {
  const channels = new Set()
  const open = () => {
    const mine = {
      onmessage: null,
      postMessage: (data) => {
        for (const other of [...channels])
          if (other !== mine) other.onmessage?.({ data })
      },
      close: () => channels.delete(mine),
    }
    channels.add(mine)
    return mine
  }
  return (id) => {
    const tab = { streams: false, hidden: false, heard: [] }
    let told
    const start = () => {
      tab.streams = true
      tab.live?.lead()
    }
    tab.live = shareLive(
      'oore',
      {
        start,
        rest: () => {
          tab.streams = false
        },
        heard: (tags) => tab.heard.push(...tags),
      },
      {
        id,
        hidden: () => tab.hidden,
        pause: () => id,
        watch: (to) => {
          told = to
          return () => {}
        },
      },
      open,
    )
    start()
    tab.turn = (hidden) => {
      tab.hidden = hidden
      told.turned()
    }
    tab.close = () => {
      tab.streams = false
      told.closed()
      tab.live.leave()
    }
    return tab
  }
}
const wait = (ms) => new Promise((done) => setTimeout(done, ms))

test('of many tabs only the one that is looked at holds a stream', () => {
  const open = browser()
  const tabs = []
  for (let id = 1; id <= 8; id += 1) {
    for (const tab of tabs) tab.turn(true)
    tabs.push(open(id))
    assert.equal(tabs.filter((tab) => tab.streams).length, 1)
  }
  tabs[7].turn(true)
  tabs[2].turn(false)
  assert.deepEqual(
    tabs.map((tab) => tab.streams),
    [false, false, true, false, false, false, false, false],
  )
})

test('a hidden tab hears what changed, and one with a stream does not', () => {
  const open = browser()
  const first = open(1)
  first.turn(true)
  const second = open(2)
  second.live.tell(['Builds'])
  assert.deepEqual(first.heard, ['Builds'])
  first.live.tell(['Apps'])
  assert.deepEqual(second.heard, [])
})

test('two windows side by side each keep theirs until one is hidden', () => {
  const open = browser()
  const [left, right] = [open(1), open(2)]
  assert.deepEqual([left.streams, right.streams], [true, true])
  left.turn(true)
  assert.deepEqual([left.streams, right.streams], [false, true])
})

test('one hidden tab takes over when the tab with the stream is closed', async () => {
  const open = browser()
  const tabs = [open(3), open(9)]
  tabs[0].turn(true)
  tabs[1].turn(true)
  const seen = open(5)
  assert.deepEqual([tabs[0].streams, tabs[1].streams], [false, false])
  seen.close()
  await wait(30)
  assert.deepEqual([tabs[0].streams, tabs[1].streams], [true, false])
})
