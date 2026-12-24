// One stream of live events for all the tabs of a browser. The tab somebody
// looks at holds it; the hidden ones hear from it what changed. When that tab
// is closed, one of the hidden ones takes over.

type Word =
  /** This tab holds a stream. */
  | { is: 'here'; id: number; seen: boolean }
  | { is: 'changed'; id: number; tags: Array<string> }
  | { is: 'gone'; id: number }

type Channel = Pick<BroadcastChannel, 'close' | 'onmessage' | 'postMessage'>

interface Page {
  hidden: () => boolean
  /** Calls back when the tab is shown, hidden or closed. */
  watch: (told: { turned: () => void; closed: () => void }) => () => void
  /** Milliseconds to wait before taking over, not the same in each tab. */
  pause: () => number
  id: number
}

interface Stream {
  start: () => void
  rest: () => void
  heard: (tags: Array<string>) => void
}

const browser = (): Page => ({
  hidden: () => document.hidden,
  watch: ({ turned, closed }) => {
    const quit = new AbortController()
    const { signal } = quit
    document.addEventListener('visibilitychange', turned, { signal })
    addEventListener('pagehide', closed, { signal })
    // A page the browser kept whole is shown again.
    addEventListener('pageshow', turned, { signal })
    return () => quit.abort()
  },
  pause: () => 200 + Math.random() * 1000,
  id: Math.random(),
})

export function shareLive(
  name: string,
  stream: Stream,
  page: Page = browser(),
  open: (name: string) => Channel = (of) => new BroadcastChannel(of),
) {
  const { id } = page
  const channel = open(name)
  let timer: ReturnType<typeof setTimeout> | undefined
  let leads = false
  let resting = false

  const wake = () => {
    clearTimeout(timer)
    if (!resting) return
    resting = false
    stream.start()
  }
  const post = (word: Word) => channel.postMessage(word)
  const lead = () => {
    leads = true
    post({ is: 'here', id, seen: !page.hidden() })
  }
  const gone = () => {
    if (leads) post({ is: 'gone', id })
    leads = false
  }
  channel.onmessage = ({ data }: MessageEvent<Word>) => {
    if (data.is === 'changed') {
      // With a stream of its own this tab already knows.
      if (resting) stream.heard(data.tags)
    } else if (data.is === 'gone') {
      clearTimeout(timer)
      if (resting) timer = setTimeout(wake, page.pause())
    } else if (page.hidden() && (data.seen || data.id < id)) {
      clearTimeout(timer)
      leads = false
      resting = true
      stream.rest()
    } else if (leads && !data.seen) {
      // A hidden tab holds one that nobody needs: this answer ends it.
      lead()
    }
  }
  const unwatch = page.watch({
    turned: () => {
      if (!page.hidden()) wake()
      if (leads) lead()
    },
    closed: gone,
  })
  return {
    lead,
    tell: (tags: Array<string>) => {
      if (tags.length > 0) post({ is: 'changed', id, tags })
    },
    leave: () => {
      clearTimeout(timer)
      gone()
      unwatch()
      channel.close()
    },
  }
}
