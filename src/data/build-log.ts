// A build's log. A finished build's log is one cached answer; a build that
// is still going is followed line by line, by stream when the daemon offers
// one and by asking every few seconds when it does not. Until somebody reads
// the log, only what the rest of the page needs of it is asked for.
import type { OoreClient } from '@oore/client/client'
import type { Build, BuildLogChunk } from '@oore/client/models'
import { getBuildLogs } from '@oore/client/operations'
import { getBuildLogsOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createEffect, createMemo, createSignal, untrack } from 'solid-js'
import { isGoing } from './builds'
import { scoped, when } from './cache'
import { client } from './client'
import { followLog } from './follow-log'
import { PAGE, readStop } from './log-glance'
import { endSession, session } from './session'

/**
 * Every line of a build's log, a page at a time. They come behind a
 * function, so that the cache does not watch thousands of them one by one.
 */
async function wholeLog(
  api: OoreClient,
  buildId: string,
  signal: AbortSignal,
): Promise<{ lines: () => Array<BuildLogChunk> }> {
  const logs: Array<BuildLogChunk> = []
  let after = -1
  for (;;) {
    signal.throwIfAborted()
    const page = await getBuildLogs({
      client: api,
      path: { build_id: buildId },
      query: { after_sequence: after >= 0 ? after : undefined, limit: PAGE },
      signal,
    })
    logs.push(...page.logs)
    after = page.logs.at(-1)?.sequence ?? after
    if (page.logs.length < PAGE) return { lines: () => logs }
  }
}

/** Of a finished log that nobody reads. */
interface Glance {
  /** The markers and the step it stopped at, or `null` if that says too little. */
  stop: () => Array<BuildLogChunk> | null
  any: boolean
}

async function glanceAt(
  api: OoreClient,
  build: Build,
  signal: AbortSignal,
): Promise<Glance> {
  if (build.status === 'failed' || build.status === 'timed_out') {
    const lines = await readStop(api, build.id, build.step_results ?? [], {
      signal,
    })
    return { stop: () => lines, any: lines !== null }
  }
  const { total } = await getBuildLogs({
    client: api,
    path: { build_id: build.id },
    query: { limit: 1 },
    signal,
  })
  return { stop: () => [], any: total > 0 }
}

export interface BuildLog {
  /**
   * The lines that are here, in order, step markers included: all so far once
   * the log is read, else the markers and the step the build stopped at.
   */
  lines: () => Array<BuildLogChunk>
  /** The daemon keeps a log of this build. */
  any: () => boolean
  /** What was asked for is still on its way. */
  loading: () => boolean
  /** The finished log could not be read. */
  failed: () => boolean
  retry: () => void
  /** All of it, for a file. */
  all: () => Promise<Array<BuildLogChunk>>
}

/**
 * The log of `build`. `reads` says whether somebody reads it, and `says`
 * whether the lines at hand tell why it stopped: the whole log is asked for
 * at the first yes to one, or no to the other. `onDone` runs when the daemon
 * says the build has ended.
 */
export function useBuildLog(
  build: () => Build,
  reads: () => boolean,
  says: (lines: Array<BuildLogChunk>) => boolean,
  onDone: () => void,
): BuildLog {
  const buildId = createMemo(() => build().id)
  const going = createMemo(() => isGoing(build()))
  const [followed, setFollowed] = createSignal<{
    of: string
    lines: Array<BuildLogChunk>
    any: boolean
  }>(() => ({ of: buildId(), lines: [], any: false }))
  /** What has been read up to now: which build, and whether all of its log. */
  const [caughtUp, setCaughtUp] = createSignal<string>()

  // Once read, it is kept up: who goes back and forth waits once.
  const read = createMemo((was?: string) =>
    was === buildId() || reads() ? buildId() : undefined,
  )
  const glance = useQuery(() => {
    const api = client()
    const now = build()
    const options = when(
      scoped(getBuildLogsOptions({ client: api, path: { build_id: now.id } })),
      !going() && !read(),
    )
    return {
      enabled: options.enabled,
      queryKey: [...options.queryKey, 'glance', now.status],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        glanceAt(api, now, signal),
    }
  })
  /** Somebody reads the log, or a glance at it does not tell enough. */
  const full = createMemo(() => {
    if (read()) return true
    if (going()) return false
    if (!glance.isSuccess) return glance.isError
    const stop = glance.data.stop()
    return !stop || (stop.length > 0 && !says(stop))
  })
  const extent = (id: string, all: boolean) => `${id} ${all}`

  // The build's page refreshes every few seconds; only another build, another
  // session, this one ending or somebody who comes to read it, should start or
  // stop the following.
  const followedId = createMemo(
    () => {
      const { instance, token } = session()
      return going() && token
        ? { id: buildId(), baseUrl: instance.baseUrl, token, all: full() }
        : undefined
    },
    {
      equals: (a, b) =>
        a?.id === b?.id &&
        a?.baseUrl === b?.baseUrl &&
        a?.token === b?.token &&
        a?.all === b?.all,
    },
  )
  createEffect(followedId, (next) => {
    if (!next) return undefined
    return followLog(untrack(client), next.id, {
      glance: !next.all,
      onRead: () => setCaughtUp(extent(next.id, next.all)),
      onLines: (lines) => setFollowed({ of: next.id, lines, any: true }),
      onDone,
      onSignedOut: () => endSession(next.token),
    })
  })

  const whole = useQuery(() => {
    const api = client()
    const id = buildId()
    const options = when(
      scoped(getBuildLogsOptions({ client: api, path: { build_id: id } })),
      !going() && full(),
    )
    return {
      enabled: options.enabled,
      queryKey: options.queryKey,
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        wholeLog(api, id, signal),
    }
  })

  const live = () => (followed().of === buildId() ? followed() : undefined)
  const lines = () => {
    if (!going()) {
      if (whole.isSuccess) return whole.data.lines()
      const stop = glance.isSuccess ? glance.data.stop() : undefined
      if (stop?.length) return stop
    }
    return live()?.lines ?? []
  }
  const loading = () => {
    if (going()) return caughtUp() !== extent(buildId(), full())
    return full() ? whole.isPending : glance.isPending
  }
  return {
    lines,
    any: () =>
      lines().length > 0 ||
      (going() ? !!live()?.any : glance.isSuccess && glance.data.any),
    loading,
    failed: () => !going() && whole.isError,
    retry: () => void whole.refetch(),
    all: async () => {
      if (full() && !loading()) return lines()
      const { signal } = new AbortController()
      return (await wholeLog(client(), buildId(), signal)).lines()
    },
  }
}
