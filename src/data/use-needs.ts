// Asks the daemon everything "Needs attention" is made of. Home lists the
// answer, and the bell wears a dot when it is not empty.
import type { OoreClient } from '@oore/client/client'
import { listSigningIdentities } from '@oore/client/operations'
import {
  getBuildInsightsOptions,
  getInboxOptions,
  listApprovalRequestsOptions,
  listBuildsOptions,
  listOperatorIncidentsOptions,
  listProjectsOptions,
  listRecentFeedbackOptions,
  listReleasesOptions,
  listRunnersOptions,
} from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo } from 'solid-js'
import { answer } from './answer'
import type { Beside } from './as-of'
import { cache, optional, scoped, when } from './cache'
import { client } from './client'
import { dismissed } from './dismissed'
import { inLanes } from './lanes'
import {
  agentNeeds,
  approvalNeeds,
  blockedBuilds,
  blockedNeeds,
  failingNeeds,
  feedbackNeeds,
  healthNeeds,
  incidentNeed,
  noRunnerNeed,
  ranked,
  releaseNeeds,
  signingNeeds,
  testflightNeeds,
  unread,
  type Need,
} from './needs'
import { can, seesEveryApp } from './permissions'
import { session } from './session'
import { signingExpiries } from './signing-expiry'
import { testflightExpiries } from './testflight-expiry'
import { nowSeconds } from './time'
import { useVitals } from './use-vitals'

/** A streak can be older than any shorter window would show. */
const INSIGHTS_DAYS = 90
const FEEDBACK_DAYS = 2
const HOUR = 3600

const SIGNING_EVERYWHERE = 'signingEverywhere'

/** One app's signing identities; an app that cannot say has none to remind of. */
async function signingOf(
  api: OoreClient,
  projectId: string,
  signal: AbortSignal,
) {
  try {
    const answer = await listSigningIdentities({
      client: api,
      path: { project_id: projectId },
      signal,
    })
    return answer.identities
  } catch {
    if (signal.aborted) throw signal.reason
    return []
  }
}

/** What is about to expire moves by the day. */
const SIGNING_STALE_MS = 60 * 60_000

/** Every release the person can see, for a page that can do without. */
export function useEveryRelease() {
  return useQuery(() =>
    optional(listReleasesOptions({ client: client(), query: { limit: 200 } })),
  )
}

/**
 * What Home itself lists. "Needs attention" reads the same answers. The
 * sidebar and the bell pass `BESIDE`, as they stand on every page.
 */
export function homeQueries(includeRunners = true, meta?: Beside) {
  const role = () => session().role
  const seesRunners = () => includeRunners && can(role(), 'runners:read')
  const builds = useQuery(() => ({
    ...scoped(listBuildsOptions({ client: client(), query: { limit: 50 } })),
    meta,
  }))
  const insights = useQuery(() =>
    optional(
      getBuildInsightsOptions({
        client: client(),
        query: { days: INSIGHTS_DAYS },
      }),
    ),
  )
  const projects = useQuery(() => ({
    ...scoped(listProjectsOptions({ client: client(), query: { limit: 100 } })),
    meta,
  }))
  const runners = useQuery(() =>
    when(
      optional(listRunnersOptions({ client: client(), query: { limit: 1 } })),
      seesRunners(),
    ),
  )
  return { builds, insights, projects, runners, seesRunners }
}

/**
 * Everything that needs someone now, broken things first. Reading it waits
 * for the answers, so read it under `<Loading>`.
 */
export function useNeeds(
  sharedHome?: ReturnType<typeof homeQueries>,
): () => Array<Need> {
  const role = () => session().role
  const repairs = () => can(role(), 'integrations:write')
  const seesSigning = () => seesEveryApp(role())

  const { builds, insights, projects, runners, seesRunners } =
    sharedHome ?? homeQueries()
  const incidents = useQuery(() =>
    when(
      optional(
        listOperatorIncidentsOptions({
          client: client(),
          query: { status: 'open' },
        }),
      ),
      repairs(),
    ),
  )
  const inbox = useQuery(() => optional(getInboxOptions({ client: client() })))
  const releases = useEveryRelease()
  const agents = useQuery(() =>
    optional(
      listApprovalRequestsOptions({
        client: client(),
        query: { status: 'pending', limit: 20 },
      }),
    ),
  )
  const feedback = useQuery(() =>
    optional(
      listRecentFeedbackOptions({
        client: client(),
        query: { days: FEEDBACK_DAYS },
      }),
    ),
  )
  const vitals = useVitals()
  // Signing reminders look across every app, so only people who can see
  // every app's signing get them. It is one question whose inputs never
  // change: a question keyed on the list of apps starts over whenever an
  // app is added, while its first answer is still on the way.
  const signing = useQuery(() => {
    const api = client()
    const { instance, token } = session()
    const apps = scoped(
      listProjectsOptions({ client: api, query: { limit: 100 } }),
    )
    return {
      // Shaped like a generated key, so a signing change asks it again.
      queryKey: [instance.id, { _id: SIGNING_EVERYWHERE, tags: ['Projects'] }],
      enabled: !!token && seesSigning(),
      queryFn: async ({ signal }: { signal: AbortSignal }) => {
        const { projects: every } = await cache.ensureQueryData({
          queryKey: apps.queryKey,
          queryFn: apps.queryFn,
        })
        const found = await inLanes(every, (project) =>
          signingOf(api, project.id, signal),
        )
        return found.flat()
      },
      staleTime: SIGNING_STALE_MS,
    }
  })

  return createMemo(() => {
    // Expiry moves by the day; the hour keeps the list still between ticks.
    const hour = Math.floor(nowSeconds() / HOUR) * HOUR
    const everyApp = answer(projects)?.projects ?? []
    const names = new Map(everyApp.map((project) => [project.id, project.name]))
    // A question per app is the slowest answer here, so the rest does not
    // wait for it: what is about to expire joins the list as it lands.
    const identities =
      seesSigning() && signing.isSuccess ? (answer(signing) ?? []) : []
    const found = ranked([
      ...(answer(runners, seesRunners())?.online_total === 0
        ? [noRunnerNeed()]
        : []),
      ...blockedNeeds(blockedBuilds(answer(builds)?.builds ?? [])),
      ...(answer(incidents, repairs())?.incidents ?? []).map(incidentNeed),
      ...failingNeeds(answer(insights)?.failing_pipelines ?? []),
      ...releaseNeeds(answer(releases)?.releases ?? [], nowSeconds()),
      // The stores' numbers join it as they land too.
      ...healthNeeds(vitals.isSuccess ? (answer(vitals)?.apps ?? []) : []),
      ...signingNeeds(signingExpiries(identities, hour), names, hour),
      ...testflightNeeds(
        testflightExpiries(answer(releases)?.releases ?? [], hour),
        hour,
      ),
      ...approvalNeeds(answer(inbox)?.items ?? []),
      ...agentNeeds(answer(agents)?.approval_requests ?? []),
      ...feedbackNeeds(answer(feedback)?.feedback ?? []),
    ])
    return unread(found, dismissed())
  })
}
