// A build's log. A finished build's log is one cached answer; a build that
// is still going is followed line by line, by stream when the daemon offers
// one and by asking every few seconds when it does not.
import type { OoreClient } from '@oore/client/client'
import type { BuildLogChunk } from '@oore/client/models'
import { getBuildLogs } from '@oore/client/operations'
import { getBuildLogsOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createEffect, createMemo, createSignal, untrack } from 'solid-js'
import { scoped, when } from './cache'
import { client } from './client'
import { followLog, PAGE } from './follow-log'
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

export interface BuildLog {
  /** Every line so far, in order, step markers included. */
  lines: () => Array<BuildLogChunk>
  /** What there is of the log is still on its way. */
  loading: () => boolean
  /** The finished log could not be read. */
  failed: () => boolean
  retry: () => void
}

/**
 * The log of the build `buildId`. `going` says whether the build can still
 * write to it; `onDone` runs when the daemon says the build has ended.
 */
export function useBuildLog(
  buildId: () => string,
  going: () => boolean,
  onDone: () => void,
): BuildLog {
  const [followed, setFollowed] = createSignal<{
    of: string
    lines: Array<BuildLogChunk>
  }>(() => ({ of: buildId(), lines: [] }))
  /** The build whose log has been read up to now. */
  const [caughtUp, setCaughtUp] = createSignal<string>()

  // The build's page refreshes every few seconds; only another build, another
  // session, or this one ending, should start or stop the following.
  const followedId = createMemo(
    () => {
      const { instance, token } = session()
      return going() && token
        ? { id: buildId(), baseUrl: instance.baseUrl, token }
        : undefined
    },
    {
      equals: (a, b) =>
        a?.id === b?.id && a?.baseUrl === b?.baseUrl && a?.token === b?.token,
    },
  )
  createEffect(followedId, (next) => {
    if (!next) return undefined
    return followLog(untrack(client), next.id, {
      onRead: () => setCaughtUp(next.id),
      onLines: (lines) => setFollowed({ of: next.id, lines }),
      onDone,
      onSignedOut: () => endSession(next.token),
    })
  })

  const whole = useQuery(() => {
    const api = client()
    const id = buildId()
    const options = when(
      scoped(getBuildLogsOptions({ client: api, path: { build_id: id } })),
      !going(),
    )
    return {
      enabled: options.enabled,
      queryKey: options.queryKey,
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        wholeLog(api, id, signal),
    }
  })

  return {
    lines: () => {
      if (!going() && whole.isSuccess) return whole.data.lines()
      const live = followed()
      return live.of === buildId() ? live.lines : []
    },
    loading: () => (going() ? caughtUp() !== buildId() : whole.isPending),
    failed: () => !going() && whole.isError,
    retry: () => void whole.refetch(),
  }
}
