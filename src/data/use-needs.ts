// Asks the daemon everything "Needs attention" is made of. Home lists the
// answer, and the bell wears a dot when it is not empty.
import type { FirebaseAppRead } from '@oore/client/models'
import {
  getBuildInsightsOptions,
  getInboxOptions,
  listApprovalRequestsOptions,
  listBuildsOptions,
  listOperatorIncidentsOptions,
  listRecentFeedbackOptions,
  listReleasesOptions,
  listRunnersOptions,
} from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createEffect, createMemo, untrack } from 'solid-js'
import { answer, unanswered } from './answer'
import type { Beside } from './as-of'
import { cache, optional, scoped, spared, when } from './cache'
import { client } from './client'
import { dismissed } from './dismissed'
import { PAGE, readRecentReleases } from './every-release'
import { readEverySigning } from './every-signing'
import { hasFeature, useMeta } from './features'
import {
  agentNeeds,
  approvalNeeds,
  blockedBuilds,
  blockedNeeds,
  FAILING_ASKED,
  failingNeeds,
  feedbackNeeds,
  folded,
  HARM,
  healthNeeds,
  firebaseNeeds,
  incidentNeed,
  noRunnerNeed,
  ranked,
  refusalNeeds,
  releaseNeeds,
  signingNeeds,
  testflightNeeds,
  unknownNeed,
  unread,
  type Need,
} from './needs'
import { can, isTester, seesEveryApp } from './permissions'
import { session } from './session'
import { expiringOf } from './signing-expiry'
import { testflightExpiries } from './testflight-expiry'
import { HOUR, nowSeconds } from './time'
import { everyApp } from './use-every-app'
import { asOne } from './as-one'
import { useVitals } from './use-vitals'

/** A streak can be older than any shorter window would show. */
const INSIGHTS_DAYS = 90
const FEEDBACK_DAYS = 2
const AGAIN_MS = 30_000

const SIGNING_EVERYWHERE = 'expiringEverywhere'

/** What is about to expire moves by the day. */
const SIGNING_STALE_MS = 60 * 60_000

/** The newest releases and all that are on their way. */
export function useEveryRelease(meta?: Beside) {
  return useQuery(() => {
    const api = client()
    const { enabled, queryKey } = scoped(
      listReleasesOptions({ client: api, query: { limit: PAGE } }),
    )
    return {
      ...spared({
        enabled,
        queryKey,
        queryFn: ({ signal }) => readRecentReleases(api, signal),
      }),
      meta,
    }
  })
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
  const insights = useQuery(() => ({
    ...optional(
      getBuildInsightsOptions({
        client: client(),
        query: { days: INSIGHTS_DAYS, failing_limit: FAILING_ASKED },
      }),
    ),
    meta,
  }))
  const projects = useQuery(() => ({ ...everyApp(), meta }))
  const runners = useQuery(() => ({
    ...when(
      optional(listRunnersOptions({ client: client(), query: { limit: 1 } })),
      seesRunners(),
    ),
    meta,
  }))
  return { builds, insights, projects, runners, seesRunners, meta }
}

/** Asks again whatever did not answer the last time. */
export const askAgain = (): Promise<void> =>
  cache.refetchQueries(
    {
      type: 'active',
      predicate: ({ state }) => state.status === 'error' || state.data === null,
    },
    { cancelRefetch: false },
  )

/** Asked together with `useNeeds`, so the count is the same everywhere. */
export function useWaiting(meta?: Beside) {
  return useQuery(() => ({
    ...optional(
      listApprovalRequestsOptions({
        client: client(),
        query: { status: 'pending', limit: 20 },
      }),
    ),
    meta,
  }))
}

/** What Oore put aside for this person, approvals of builds among it. */
export function useInbox(meta?: Beside) {
  return useQuery(() => ({
    ...optional(getInboxOptions({ client: client() })),
    meta,
  }))
}

/**
 * Everything that needs someone now, what does the most harm first. Reading
 * it waits for the answers, so read it under `<Loading>`. The slow ones, the
 * stores' numbers and signing, join it as they land.
 */
export function useNeeds(
  sharedHome?: ReturnType<typeof homeQueries>,
): () => Array<Need> {
  return askNeeds(sharedHome).needs
}

/**
 * An older daemon is asked for signing app by app. Up to this many answer
 * soon, and the list waits for them; hundreds take their time, and it is drawn
 * without. A newer one answers at once, like everything else here.
 */
const SOON_APPS = 50
const PATIENCE_MS = 1000
const SHORT_PATIENCE_MS = 700

/**
 * The list as Home, the bell and the wall show it: one trouble in many apps
 * is one row, and a source that did not answer is said first. It is drawn
 * once, whole: what lands after that stands under it.
 */
export function useNeedList(
  sharedHome?: ReturnType<typeof homeQueries>,
): () => Array<Need> {
  return askNeedList(sharedHome).list
}

/** The same, and whether it is whole, for the bell. */
export function askNeedList(sharedHome?: ReturnType<typeof homeQueries>) {
  const {
    needs,
    projects,
    signing,
    vitals,
    seesSigning,
    atOnce,
    unknown,
    whole,
  } = askNeeds(sharedHome)
  // What never answered is asked again on its own: a wall has nobody to press.
  createEffect(
    () => unknown().length > 0,
    (some) => {
      if (!some) return undefined
      const timer = setInterval(() => void askAgain(), AGAIN_MS)
      return () => clearInterval(timer)
    },
  )

  const soon = createMemo(
    () => !atOnce() && (asOne(projects)?.total ?? 0) <= SOON_APPS,
  )
  const patience = createMemo(() => {
    const most = soon() ? PATIENCE_MS : SHORT_PATIENCE_MS
    return new Promise<true>((done) => {
      setTimeout(() => done(true), most)
    })
  })
  const slow = () => seesSigning() && signing.isPending
  /** The list was drawn before signing answered. */
  const late = createMemo((was?: boolean) => was || (slow() && patience()))
  const list = createMemo(() => {
    // Read for the wait alone: a first answer is worth a moment.
    answer(vitals)
    const hour = Math.floor(nowSeconds() / HOUR) * HOUR
    const found = needs().map((need) =>
      late() && need.key.startsWith('signing-')
        ? { ...need, harm: HARM.late }
        : need,
    )
    return [...unknownNeed(unknown()), ...folded(found, hour)]
  })
  return { list, whole }
}

function askNeeds(sharedHome?: ReturnType<typeof homeQueries>) {
  const role = () => session().role
  const repairs = () => can(role(), 'integrations:write')
  const seesSigning = () => seesEveryApp(role())
  /** What testers wrote is for the people who build. */
  const readsNotes = () => !isTester(role())

  const { builds, insights, projects, runners, seesRunners, meta } =
    sharedHome ?? homeQueries()
  const incidents = useQuery(() => ({
    ...when(
      optional(
        listOperatorIncidentsOptions({
          client: client(),
          query: { status: 'open' },
        }),
      ),
      repairs(),
    ),
    meta,
  }))
  const inbox = useInbox(meta)
  const releases = useEveryRelease(meta)
  const agents = useWaiting(meta)
  const feedback = useQuery(() => ({
    ...when(
      optional(
        listRecentFeedbackOptions({
          client: client(),
          query: { days: FEEDBACK_DAYS },
        }),
      ),
      readsNotes(),
    ),
    meta,
  }))
  const vitals = useVitals(meta)
  // Signing reminders look across every app, so only people who can see
  // every app's signing get them. It is one question whose inputs never
  // change: a question keyed on the list of apps starts over whenever an
  // app is added, while its first answer is still on the way.
  const signing = useQuery(() => {
    const api = client()
    const { instance, token } = session()
    const apps = everyApp()
    return {
      // Shaped like a generated key, so a signing change asks it again.
      queryKey: [instance.id, { _id: SIGNING_EVERYWHERE, tags: ['Projects'] }],
      enabled: !!token && seesSigning(),
      queryFn: async ({ signal }: { signal: AbortSignal }) => {
        const has = await hasFeature('signing_expiry')
        return readEverySigning(
          api,
          has,
          async () => (await cache.ensureQueryData(apps)).projects,
          signal,
        )
      },
      staleTime: SIGNING_STALE_MS,
      meta,
    }
  })

  const daemon = useMeta(meta)
  /** The daemon answers for every app at once. */
  const atOnce = () =>
    answer(daemon)?.features.includes('signing_expiry') ?? false
  /** How many failing pipelines the daemon names: an older one stops at five. */
  const named = () => (atOnce() ? FAILING_ASKED : undefined)
  /** What was asked and never answered, by the name a person knows. */
  const unknown = createMemo(() =>
    [
      unanswered(insights) && 'build results',
      unanswered(releases) && 'releases',
      vitals.isSuccess && unanswered(vitals) && 'store health',
      seesSigning() &&
        !signing.isPending &&
        (unanswered(signing) || answer(signing)?.partial) &&
        'signing',
      (unanswered(inbox) || unanswered(agents)) && 'approvals',
      unanswered(runners, seesRunners()) && 'runners',
      unanswered(incidents, repairs()) && 'credential checks',
      unanswered(feedback, readsNotes()) && 'tester notes',
    ].filter((name) => name !== false && name !== undefined),
  )

  const needs = createMemo(() => {
    // Expiry moves by the day; the hour keeps the list still between ticks.
    const now = nowSeconds()
    const hour = Math.floor(now / HOUR) * HOUR
    const every = asOne(projects)?.projects ?? []
    // With an older daemon it is a question per app, the slowest answer here,
    // so the rest does not wait: what is about to expire joins as it lands.
    const dates =
      seesSigning() && signing.isSuccess ? (asOne(signing)?.dates ?? []) : []
    const results = asOne(insights)
    const most = named()
    const measured = vitals.isSuccess ? (asOne(vitals)?.apps ?? []) : []
    // An older daemon says nothing of Firebase here.
    const crashes: ReadonlyArray<FirebaseAppRead> | undefined = vitals.isSuccess
      ? asOne(vitals)?.firebase
      : undefined
    const machines = asOne(runners, seesRunners())
    const listed = asOne(builds)?.builds ?? []
    const broken = asOne(incidents, repairs())?.incidents ?? []
    const released = asOne(releases)?.releases ?? []
    const waiting = asOne(inbox)?.items ?? []
    const asking = asOne(agents)?.approval_requests ?? []
    const notes = asOne(feedback, readsNotes())?.feedback ?? []
    const found = untrack(() => {
      const names = new Map(every.map((project) => [project.id, project.name]))
      return ranked([
        ...(machines?.online_total === 0 ? [noRunnerNeed()] : []),
        ...blockedNeeds(blockedBuilds(listed)),
        ...broken.map(incidentNeed),
        ...(results ? failingNeeds(results, most) : []),
        ...releaseNeeds(released, now),
        ...healthNeeds(measured),
        ...refusalNeeds(measured, hour),
        ...firebaseNeeds(crashes ?? [], hour),
        ...signingNeeds(expiringOf(dates, hour), names, hour),
        ...testflightNeeds(testflightExpiries(released, hour), hour),
        ...approvalNeeds(waiting),
        ...agentNeeds(asking, now, released),
        ...feedbackNeeds(notes),
      ])
    })
    return unread(found, dismissed())
  })
  /** Everything answered just now, so what is not in the list is over. */
  const whole = createMemo(
    () =>
      unknown().length === 0 &&
      [
        builds,
        insights,
        projects,
        runners,
        incidents,
        inbox,
        releases,
        agents,
        feedback,
        vitals,
        signing,
      ].every((asked) => !asked.isFetching && !asked.isError),
  )
  return {
    needs,
    projects,
    signing,
    vitals,
    seesSigning,
    atOnce,
    unknown,
    whole,
  }
}
