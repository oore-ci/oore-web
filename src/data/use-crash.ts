// Asking for one crash of an app, one report of it and its explanation.
import type { CrashEvent, ReleaseStore } from '@oore/client/models'
import { explainCrash, getCrashEvent } from '@oore/client/operations'
import {
  getCrashEventOptions,
  getCrashExplanationOptions,
  getCrashOptions,
  getInstanceMetaOptions,
  listCrashesOptions,
} from '@oore/client/solid-query'
import { keepPreviousData, useMutation, useQuery } from '@tanstack/solid-query'
import { cache, optional, scoped, when } from './cache'
import { client } from './client'
import { explanationPoll } from './explanation'
import { refusal, refusalCode } from './refusal'

/** Every answer is read from Crashlytics, whose numbers move slowly. */
const STALE_MS = 5 * 60_000
const MS = 1000

export interface CrashRef {
  projectId: string
  store: ReleaseStore
  crashId: string
}

const pathOf = (of: CrashRef) => ({
  project_id: of.projectId,
  crash_id: of.crashId,
})

export function useCrash(
  of: () => CrashRef,
  version: () => string | undefined,
) {
  return useQuery(() => ({
    ...scoped(
      getCrashOptions({
        client: client(),
        path: pathOf(of()),
        query: { store: of().store, version: version() },
      }),
    ),
    staleTime: STALE_MS,
    // Another version is other numbers of the same crash.
    placeholderData: keepPreviousData,
  }))
}

/** One report, or why Crashlytics did not give it. */
export type Reported = { event: CrashEvent } | { why: string }

const NO_REPORT = new Set(['crash_not_found', 'crashlytics_unavailable'])

/** What one device reported. It never changes once it is there. */
export function useCrashEvent(
  of: () => CrashRef,
  eventId: () => string | undefined,
) {
  return useQuery(() => {
    const sent = {
      client: client(),
      path: { ...pathOf(of()), event_id: eventId() ?? '' },
      query: { store: of().store },
    }
    return {
      ...when(
        optional({
          queryKey: getCrashEventOptions(sent).queryKey,
          queryFn: async ({ signal }): Promise<Reported> => {
            try {
              return { event: await getCrashEvent({ ...sent, signal }) }
            } catch (cause) {
              if (!NO_REPORT.has(refusalCode(cause) ?? '')) throw cause
              return { why: refusal(cause, '') }
            }
          },
        }),
        eventId() !== undefined,
      ),
      staleTime: ({ state }) =>
        state.data && 'event' in state.data ? Infinity : 0,
    }
  })
}

/**
 * The open crashes and ANRs of one version, or the errors it caught. `null`
 * from an older daemon.
 */
export function useVersionCrashes(
  of: () => { projectId: string; store: ReleaseStore },
  version: () => string,
  nonFatal = false,
) {
  return useQuery(() => ({
    ...optional(
      listCrashesOptions({
        client: client(),
        path: { project_id: of().projectId },
        query: {
          store: of().store,
          version: version(),
          non_fatal: nonFatal || undefined,
        },
      }),
    ),
    staleTime: STALE_MS,
  }))
}

/** Its explanation, `null` when nobody asked, and the way to ask. */
export function useCrashExplanation(of: () => CrashRef) {
  const asked = () =>
    optional(
      getCrashExplanationOptions({
        client: client(),
        path: pathOf(of()),
        query: { store: of().store },
      }),
    )
  const found = useQuery(() => ({
    ...asked(),
    refetchInterval: (query) =>
      explanationPoll(query.state.data, undefined, Date.now() / MS),
  }))
  const meta = useQuery(() =>
    optional(getInstanceMetaOptions({ client: client() })),
  )
  const explain = useMutation(() => {
    const { queryKey } = asked()
    const sent = {
      client: client(),
      path: pathOf(of()),
      query: { store: of().store },
    }
    return {
      mutationFn: () => explainCrash({ ...sent, body: { refresh: true } }),
      onSuccess: async (explanation) => {
        // An answer still on its way must not replace the new record.
        await cache.cancelQueries({ queryKey })
        cache.setQueryData(queryKey, explanation)
      },
    }
  })
  return {
    found,
    explain,
    /** Whether the owner lets crashes be sent to an AI. */
    offered: () =>
      (meta.isSuccess ? meta.data : undefined)?.features.includes(
        'ai_explain_crashes',
      ) ?? false,
  }
}
